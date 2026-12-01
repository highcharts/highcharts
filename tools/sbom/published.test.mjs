/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import tar from 'tar-stream';

import { analyzeProduct, readPublishedTarball } from './published.mjs';

test('published npm evidence binds registry integrity, package name and version', async t => {
    const directory = await mkdtemp(join(tmpdir(), 'published-sbom-'));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const file = join(directory, 'release.tgz');
    const manifest = { name: '@highcharts/react', version: '1.0.0' };
    const pack = tar.pack();
    const contents = buffer(pack);
    pack.entry({ name: 'package/package.json' }, JSON.stringify(manifest));
    pack.entry({ name: 'package/index.js' }, 'export default 1;');
    pack.finalize();
    const bytes = gzipSync(await contents);
    await writeFile(file, bytes);
    const options = {
        file, ...manifest, entryPaths: ['index.js'],
        integrity: 'sha512-' + createHash('sha512').update(bytes).digest('base64')
    };
    const release = await readPublishedTarball(options);
    assert.deepEqual(release.manifest, manifest);
    assert.equal(release.entryText.get('index.js'), 'export default 1;');
    assert.equal(release.files.length, 2);

    await assert.rejects(readPublishedTarball({ ...options, integrity: 'wrong' }), /integrity mismatch/);
    await assert.rejects(readPublishedTarball({ ...options, name: 'highcharts' }), /name mismatch/);
    await assert.rejects(readPublishedTarball({ ...options, version: '1.1.0' }), /version mismatch/);
});

test('an unavailable chart ZIP preserves the verified npm report and declared dependencies', async t => {
    const output = await mkdtemp(join(tmpdir(), 'published-sbom-'));
    t.after(() => rm(output, { recursive: true, force: true }));
    t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
    const npm = {
        manifest: { name: 'highcharts', dependencies: { example: '^1.0.0' } },
        version: '1.0.0', files: [], sha256: 'a'.repeat(64)
    };
    const record = { artifacts: [] };
    await assert.rejects(analyzeProduct('stock', { npm }, output, output, record), /HTTP 404/);
    assert.equal(record.artifacts.length, 1);
    const [artifact] = record.artifacts;
    assert.equal(artifact.channel, 'npm');
    assert.deepEqual(artifact.declaredDependencies, npm.manifest.dependencies);
    const inventory = await readFile(join(output, artifact.fileIndex));
    assert.equal(createHash('sha256').update(inventory).digest('hex'), artifact.fileIndexSha256);
});
