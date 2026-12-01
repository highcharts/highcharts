/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import gulp from 'gulp';
import zip from 'gulp-zip';
import {
    fileInventory, recordCandidateEvidence, sha256
} from '../nightly-package-validation-prototype/package-evidence.mjs';
import { readPackResult } from '../nightly-package-validation-prototype/npm-pack.mjs';

const cli = fileURLToPath(new URL('./core.mjs', import.meta.url));
const identity = { sourceSha: 'b'.repeat(40), runId: '100', attempt: '2' };
const version = '13.1.1';
const zipVersion = `${version}-modified`;
const core = `!/**\n * Highcharts JS v${zipVersion} (2026-09-20)\n */\n`;
const reports = ['index.json', 'npm.cdx.json', 'zip.cdx.json'];

async function writeZip(root, name, entry) {
    await writeFile(join(root, 'code', 'highcharts.js'), entry);
    await pipeline(
        gulp.src('code/highcharts.js', { base: root, cwd: root }),
        zip(name),
        gulp.dest(root)
    );
    return join(root, name);
}

async function fixture(t) {
    const root = await mkdtemp(join(tmpdir(), 'sbom-cli-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const candidate = join(root, 'candidate');
    const staged = join(root, 'staged');
    await Promise.all(
        [candidate, staged, join(root, 'code')].map(directory => mkdir(directory))
    );

    await Promise.all([
        writeFile(join(staged, 'highcharts.js'), core),
        writeFile(join(staged, 'package.json'), JSON.stringify({
            name: 'highcharts',
            version,
            main: 'highcharts.js',
            peerDependencies: { jspdf: '^4.1.0', 'svg2pdf.js': '^2.7.0' },
            peerDependenciesMeta: { jspdf: { optional: true }, 'svg2pdf.js': { optional: true } }
        }))
    ]);
    const pack = execFileSync('npm', ['pack', './staged', '--ignore-scripts', '--offline', '--json'], {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, npm_config_cache: join(root, 'npm-cache') },
        shell: process.platform === 'win32'
    });
    const { filename } = readPackResult(pack, 'highcharts');
    const files = fileInventory(staged);
    const buildAttempt = '1';
    const build = JSON.stringify({
        sourceSha: identity.sourceSha,
        runId: identity.runId,
        buildAttempt,
        workflowSha: identity.sourceSha,
        metadataBefore: 'c'.repeat(40),
        metadataAfter: 'c'.repeat(40),
        sourceLockSha256: 'd'.repeat(64),
        node: process.version,
        npm: '11.20.0',
        directorySha256: sha256(JSON.stringify(files)),
        files
    });
    await Promise.all([
        rename(join(root, filename), join(candidate, 'candidate.tgz')),
        writeFile(join(candidate, 'build-manifest.json'), build),
        writeFile(join(candidate, 'pack.json'), pack)
    ]);
    const digest = recordCandidateEvidence(root, 'highcharts', identity);

    async function handoff(path, name = 'handoff.json') {
        const result = join(root, name);
        await writeFile(result, JSON.stringify({
            sourceSha: identity.sourceSha,
            runId: identity.runId,
            buildAttempt,
            version,
            zipVersion,
            buildManifestSha256: sha256(build),
            zipSha256: sha256(await readFile(path))
        }));
        return result;
    }

    const zipFile = await writeZip(root, 'core.zip', core);
    const handoffFile = await handoff(zipFile);

    function run(output, options = {}) {
        const result = spawnSync(process.execPath, [
            cli,
            '--candidate', candidate,
            '--zip', options.zip ?? zipFile,
            '--handoff', options.handoff ?? handoffFile,
            '--output', output,
            '--source-sha', identity.sourceSha,
            '--run-id', identity.runId,
            '--attempt', options.attempt ?? identity.attempt,
            '--candidate-sha256', options.digest ?? digest
        ], { encoding: 'utf8' });
        assert.ifError(result.error);
        return result;
    }

    const zipDigest = sha256(await readFile(zipFile));
    return { root, digest, zipDigest, handoff, run };
}

test('Core SBOM CLI binds npm and ZIP evidence and preserves a previous report', async t => {
    const { root, digest, zipDigest, handoff, run } = await fixture(t);
    const output = join(root, 'report');
    const first = run(output);
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual((await readdir(output)).sort(), reports);

    const readReports = () => Promise.all(reports.map(name => readFile(join(output, name), 'utf8')));
    const originals = await readReports();
    const index = JSON.parse(originals[0]);
    assert.equal(index.sourceSha, identity.sourceSha);
    assert.equal(index.runId, identity.runId);
    assert.equal(index.attempt, identity.attempt);
    assert.equal(index.buildAttempt, '1');
    assert.deepEqual(index.artifacts.map(({ channel, sha256, coverage, sbom, sbomSha256 }) => (
        [channel, sha256, coverage, sbom, sbomSha256]
    )), [
        ['npm', digest, 'partial', 'npm.cdx.json', sha256(originals[1])],
        ['zip', zipDigest, 'partial', 'zip.cdx.json', sha256(originals[2])]
    ]);
    assert.deepEqual(index.artifacts[0].externalPeers.map(({ name, range, optional }) => (
        [name, range, optional]
    )), [['jspdf', '^4.1.0', true], ['svg2pdf.js', '^2.7.0', true]]);
    assert.equal(new Map(index.artifacts[0].files).get('highcharts.js'), sha256(core));
    for (const [contents, expectedVersion] of [[originals[1], version], [originals[2], zipVersion]]) {
        const bom = JSON.parse(contents);
        assert.equal(bom.bomFormat, 'CycloneDX');
        assert.equal(bom.specVersion, '1.6');
        assert.equal(bom.metadata.component.version, expectedVersion);
        assert(bom.compositions.some(composition => composition.aggregate === 'incomplete'));
    }

    const second = run(output);
    assert.notEqual(second.status, 0, second.stdout);
    assert.deepEqual(await readReports(), originals);

    const changedZip = await writeZip(root, 'changed.zip', core + 'changed');
    const failures = [
        ['zip-digest', { zip: changedZip }, /zip.*digest|zip.*SHA-256/iu],
        ['candidate-digest', { digest: '0'.repeat(64) }, /Candidate tarball digest mismatch/u],
        ['candidate-attempt', { attempt: '1' }, /Candidate provenance attempt mismatch/u],
        ['different-core-entry', {
            zip: changedZip,
            handoff: await handoff(changedZip, 'changed-handoff.json')
        }, /Core entry differs/iu]
    ];
    for (const [name, options, expected] of failures) {
        const rejected = join(root, name);
        const result = run(rejected, options);
        assert.notEqual(result.status, 0, result.stdout);
        assert.match(result.stderr, expected);
        await assert.rejects(readdir(rejected), { code: 'ENOENT' });
    }
});
