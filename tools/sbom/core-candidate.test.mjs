/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import tar from 'tar-stream';
import {
    recordCandidateEvidence, sha256
} from '../nightly-package-validation-prototype/package-evidence.mjs';
import { readCandidate } from './core-candidate.mjs';

const sourceSha = 'a'.repeat(40);
const identity = { sourceSha, runId: '100', attempt: '2' };
const packageName = 'highcharts';
const version = '13.1.1';
const manifest = {
    name: packageName,
    version,
    peerDependencies: { jspdf: '^4.1.0' },
    peerDependenciesMeta: { jspdf: { optional: true } }
};
const packageFile = [{ name: 'package/package.json' }, JSON.stringify(manifest)];
const entryFile = [{ name: 'package/highcharts.js' }, 'staged'];

async function writeFixture(t, entries) {
    const root = await mkdtemp(join(tmpdir(), 'sbom-candidate-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const directory = join(root, 'candidate');
    await mkdir(directory);

    const archive = tar.pack();
    const bytes = buffer(archive);
    for (const [header, body] of entries) {
        archive.entry(header, body);
    }
    archive.finalize();
    const tarball = gzipSync(await bytes);
    const packFiles = [packageFile, entryFile].map(([{ name }, body]) => ({
        path: name.slice('package/'.length),
        size: Buffer.byteLength(body)
    }));
    const files = [packageFile, entryFile].map(([{ name }, body]) =>
        [name.slice('package/'.length), sha256(body)]);
    await Promise.all([
        writeFile(join(directory, 'candidate.tgz'), tarball),
        writeFile(join(directory, 'pack.json'), JSON.stringify([{
            name: packageName,
            version,
            filename: 'highcharts-13.1.1.tgz',
            integrity: 'sha512-' + createHash('sha512').update(tarball).digest('base64'),
            files: packFiles
        }])),
        writeFile(join(directory, 'build-manifest.json'), JSON.stringify({
            sourceSha,
            runId: identity.runId,
            buildAttempt: '1',
            directorySha256: sha256(JSON.stringify(files)),
            files
        }))
    ]);

    const digest = recordCandidateEvidence(root, packageName, identity);
    return { directory, digest };
}

test('reads actual candidate members and the packed manifest', async t => {
    const { directory, digest } = await writeFixture(t, [packageFile, entryFile]);
    const result = await readCandidate(directory, identity, digest);
    assert.equal(result.name, packageName);
    assert.equal(result.version, version);
    assert.equal(result.sha256, digest);
    assert.deepEqual(result.manifest, manifest);
    assert.deepEqual(result.files, [
        ['highcharts.js', sha256(entryFile[1])],
        ['package.json', sha256(packageFile[1])]
    ]);
    assert.equal(result.build.buildAttempt, '1');
    await assert.rejects(readCandidate(directory, identity, '0'.repeat(64)),
        /Candidate tarball digest mismatch/u);
    await assert.rejects(readCandidate(directory, { ...identity, attempt: '1' }, digest),
        /Candidate provenance attempt mismatch/u);
});

test('rejects tar members that differ from the verified candidate inventory', async t => {
    const invalid = [
        ['changed content with the same byte count', [entryFile[0], 'edited'], /tar member digest mismatch/u],
        ['extra file', [{ name: 'package/extra.js' }, 'extra'], /Unexpected or duplicate/u],
        ['duplicate file', packageFile, /Unexpected or duplicate/u],
        ['unsafe name', [{ name: 'package/sub/../highcharts.js' }, 'staged'], /Unexpected candidate tar path/u],
        ['link', [{ name: 'package/highcharts.js', type: 'symlink', linkname: 'other.js' }],
            /Expected a regular candidate tar member/u],
        ['missing file', null, /missing a packed file/u]
    ];
    for (const [name, member, expected] of invalid) {
        await t.test(name, async subtest => {
            const entries = member ? [packageFile, member] : [packageFile];
            const { directory, digest } = await writeFixture(subtest, entries);
            await assert.rejects(readCandidate(directory, identity, digest), expected);
        });
    }
});
