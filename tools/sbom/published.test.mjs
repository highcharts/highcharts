/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import gulp from 'gulp';
import zip from 'gulp-zip';
import tar from 'tar-stream';

import scriptsMinify from '../libs/scripts-minify.js';
import { analyzeProduct, readPublishedTarball } from './published.mjs';

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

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

test('an unavailable Core ZIP preserves the verified npm report and declared dependencies', async t => {
    const output = await mkdtemp(join(tmpdir(), 'published-sbom-'));
    t.after(() => rm(output, { recursive: true, force: true }));
    t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
    const npm = {
        manifest: { name: 'highcharts', dependencies: { example: '^1.0.0' } },
        version: '1.0.0', files: [], sha256: 'a'.repeat(64)
    };
    const record = { artifacts: [] };
    await assert.rejects(analyzeProduct('core', { npm }, output, output, record), /HTTP 404/);
    assert.equal(record.artifacts.length, 1);
    const [artifact] = record.artifacts;
    assert.equal(artifact.channel, 'npm');
    assert.deepEqual(artifact.declaredDependencies, npm.manifest.dependencies);
    const inventory = await readFile(join(output, artifact.fileIndex));
    assert.equal(sha256(inventory), artifact.fileIndexSha256);
});

for (const [scenario, expectedNote] of [
    ['replayable map', null],
    ['missing map', /Missing Core source bundle or minifier map/u],
    ['changed map', /Core source map differs from SWC replay/u]
]) {
    test(`published Core inventory with a ${scenario}`, async t => {
        const root = await mkdtemp(join(tmpdir(), 'published-core-sbom-'));
        t.after(() => rm(root, { recursive: true, force: true }));
        const output = join(root, 'reports');
        await mkdir(output);
        await mkdir(join(root, 'code'));
        const version = '13.1.1';
        const path = 'es-modules/Core/Fixture.js';
        const source = `/**
 * @license Highcharts JS v${version}
 */
(function(root, factory) { root.Highcharts = factory(); })(this, () => {
/******/ (() => {
;// ./code/${path}
globalThis.highchartsFixture = globalThis.highchartsFixture + 5;
/******/ })();
});`;
        const compiled = await scriptsMinify(source);
        const stock = `/*!\n * Highcharts Stock v${version}\n */`;
        await writeFile(join(root, 'code/highcharts.js'), compiled.code);
        await writeFile(join(root, 'code/highcharts.src.js'), source);
        await writeFile(join(root, 'code/highstock.js'), stock);
        const corePaths = ['code/highcharts.js', 'code/highcharts.src.js'];
        if (scenario !== 'missing map') {
            corePaths.push('code/highcharts.js.map');
            await writeFile(join(root, 'code/highcharts.js.map'),
                scenario === 'replayable map' ? compiled.map : '{}');
        }
        for (const [file, paths] of [['core-fixture.zip', corePaths], ['stock-fixture.zip', ['code/highstock.js']]]) {
            await pipeline(gulp.src(paths, { cwd: root, base: root }), zip(file), gulp.dest(root));
        }
        t.mock.method(globalThis, 'fetch', async url => {
            const filename = url.includes('Highcharts-Stock-') ? 'stock-fixture.zip' : 'core-fixture.zip';
            return new Response(await readFile(join(root, filename)));
        });
        const release = {
            npm: {
                manifest: { name: 'highcharts', version },
                version,
                sha256: 'a'.repeat(64),
                files: [
                    ['highcharts.js', sha256(compiled.code)], ['highcharts.src.js', sha256(source)],
                    ['highstock.js', sha256(stock)], [path, sha256('published standalone module')]
                ]
            }
        };
        const record = { artifacts: [] };
        await analyzeProduct('core', release, root, output, record);
        const [npmArtifact, zipArtifact] = record.artifacts;
        const [npmBom, zipBom] = await Promise.all(record.artifacts.map(async artifact => {
            return JSON.parse(await readFile(join(output, artifact.sbom), 'utf8'));
        }));
        assert(!Object.hasOwn(zipArtifact, 'bundleEvidence'));
        assert.equal(npmArtifact.coverage, 'partial');
        assert.equal(zipArtifact.coverage, 'partial');
        if (expectedNote) {
            assert.match(zipArtifact.notes.join('\n'), expectedNote);
            assert(!Object.hasOwn(record, 'bundleEvidence'));
            assert.deepEqual(npmBom.components, []);
            assert.deepEqual(zipBom.components, []);
        } else {
            assert.equal(record.bundleEvidence.mapSha256, sha256(compiled.map));
            assert(record.bundleEvidence.attributedBytes > 0);
            for (const [bom, location] of [[npmBom, 'highcharts.js'], [zipBom, 'code/highcharts.js']]) {
                assert.equal(bom.components.length, 1);
                assert.equal(bom.components[0].name, path);
                assert.deepEqual(bom.components[0].evidence.occurrences, [{ location }]);
                assert.deepEqual(bom.dependencies, [{ ref: 'product', dependsOn: [bom.components[0]['bom-ref']] }]);
            }
        }

        const stockRecord = { artifacts: [] };
        await analyzeProduct('stock', release, root, output, stockRecord);
        assert.equal(stockRecord.artifacts[0], npmArtifact);
        assert(!Object.hasOwn(stockRecord, 'bundleEvidence'));
    });
}
