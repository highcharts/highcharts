/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import gulp from 'gulp';
import zip from 'gulp-zip';
import tar from 'tar-stream';

import scriptsMinify from '../libs/scripts-minify.js';
import { analyzeRelease, readPublishedTarball } from './published.mjs';

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

async function chartFixture(root, { entry, title, version, modules, map = 'valid', zipFiles = {} }) {
    const source = `/**
 * @license ${title} v${version}
 */
(function(root, factory) { root.Highcharts = factory(); })(this, () => {
/******/ (() => {
${modules.map((path, index) => `;// ./code/${path}
globalThis.highchartsFixture = globalThis.highchartsFixture + ${index + 5};`).join('\n')}
/******/ })();
});`;
    const compiled = await scriptsMinify(source);
    const sourceEntry = entry.replace('.js', '.src.js');
    const mapEntry = entry + '.map';
    const members = [[entry, compiled.code], [sourceEntry, source]];
    if (map !== 'missing') {
        members.push([mapEntry, map === 'valid' ? compiled.map : '{}']);
    }
    for (const [path, bytes] of members) {
        await writeFile(join(root, 'code', path), bytes);
    }
    for (const [path, bytes] of Object.entries(zipFiles)) {
        const file = join(root, path);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, bytes);
    }
    const archive = `${entry}.zip`;
    const paths = [...members.map(([path]) => 'code/' + path), ...Object.keys(zipFiles)];
    await pipeline(gulp.src(paths, { cwd: root, base: root }), zip(archive), gulp.dest(root));
    return {
        archive,
        mapSha256: sha256(compiled.map),
        files: members.filter(([path]) => path !== mapEntry).map(([path, bytes]) => [path, sha256(bytes)])
    };
}

function chartRelease(version, files) {
    return { npm: { manifest: { name: 'highcharts', version }, version, files, sha256: 'a'.repeat(64) } };
}

async function readBom(output, artifact) {
    const content = await readFile(join(output, artifact.sbom), 'utf8');
    assert.equal(sha256(content), artifact.sbomSha256);
    return JSON.parse(content);
}

async function readFileIndex(output, artifact) {
    const content = await readFile(join(output, artifact.fileIndex));
    assert.equal(sha256(content), artifact.fileIndexSha256);
    return JSON.parse(content);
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
    await analyzeRelease(['core'], { npm }, output, output, { core: record });
    assert.match(record.error, /HTTP 404/);
    assert.equal(record.artifacts.length, 1);
    const [artifact] = record.artifacts;
    assert.equal(artifact.channel, 'npm');
    assert.deepEqual(artifact.declaredDependencies, npm.manifest.dependencies);
    const inventory = await readFile(join(output, artifact.fileIndex));
    assert.equal(sha256(inventory), artifact.fileIndexSha256);
});

for (const [scenario, expectedNote] of [
    ['valid', null],
    ['missing', /Missing highcharts\.src\.js or highcharts\.js\.map/u],
    ['changed', /source map differs from SWC replay/u]
]) {
    test(`published Core inventory with a ${scenario} map`, async t => {
        const root = await mkdtemp(join(tmpdir(), 'published-core-sbom-'));
        t.after(() => rm(root, { recursive: true, force: true }));
        const output = join(root, 'reports');
        await mkdir(output);
        await mkdir(join(root, 'code'));
        const version = '13.1.1';
        const path = 'es-modules/Core/Fixture.js';
        const moduleBytes = 'published standalone module';
        const zipFiles = {
            ['code/' + path]: moduleBytes,
            'code/es5/highcharts.js': 'legacy JS',
            'code/esm/highcharts.js': 'bundled ESM',
            'code/lib/other.js': 'unmatched supplier JS',
            'examples/demo/index.html': '<script src="../../code/highcharts.js"></script>',
            'graphics/icon.svg': '<svg/>'
        };
        const fixture = await chartFixture(root, {
            entry: 'highcharts.js', title: 'Highcharts JS', version, modules: [path], map: scenario, zipFiles
        });
        t.mock.method(globalThis, 'fetch', async () => new Response(await readFile(join(root, fixture.archive))));
        const release = chartRelease(version, [
            ...fixture.files, [path, sha256(moduleBytes)], ['highcharts.d.ts', sha256('export {};')]
        ]);
        const record = { artifacts: [] };
        await analyzeRelease(['core'], release, root, output, { core: record });
        assert.equal(record.error, undefined);
        const [npmArtifact, zipArtifact] = record.artifacts;
        const [npmBom, zipBom] = await Promise.all(record.artifacts.map(artifact => readBom(output, artifact)));
        assert(!Object.hasOwn(zipArtifact, 'bundleEvidence'));
        assert.equal(npmArtifact.coverage, 'partial');
        assert.equal(zipArtifact.coverage, 'partial');
        const [npmIndex, zipIndex] = await Promise.all(record.artifacts.map(artifact => readFileIndex(output, artifact)));
        assert.deepEqual(npmIndex, release.npm.files);
        const expectedZipIndex = [
            ...fixture.files.map(([file, digest]) => ['code/' + file, digest]),
            ...Object.entries(zipFiles).map(([file, bytes]) => [file, sha256(bytes)]),
            ...(scenario === 'missing' ? [] : [['code/highcharts.js.map', scenario === 'valid' ? fixture.mapSha256 : sha256('{}')]])
        ];
        assert.deepEqual(new Map(zipIndex), new Map(expectedZipIndex));
        assert.equal(zipIndex.length, expectedZipIndex.length);
        const occurrenceFiles = expectedNote ? 0 : 1;
        for (const [artifact, files, bom] of [[npmArtifact, npmIndex, npmBom], [zipArtifact, zipIndex, zipBom]]) {
            const { categories, indexedFiles, filesWithComponentOccurrences } = artifact.fileSummary;
            assert.equal(indexedFiles, files.length);
            assert.equal(categories.reduce((sum, category) => sum + category.indexedFiles, 0), files.length);
            assert.equal(filesWithComponentOccurrences, occurrenceFiles);
            assert.deepEqual(categories.find(category => category.category === 'entry-javascript'), {
                category: 'entry-javascript', indexedFiles: 1, filesWithComponentOccurrences: occurrenceFiles
            });
            assert.deepEqual(categories.find(category => category.category === 'standalone-esm'), {
                category: 'standalone-esm', indexedFiles: 1, filesWithComponentOccurrences: 0
            });
            assert.equal(bom.compositions[0].aggregate, 'incomplete');
        }
        assert.deepEqual(zipArtifact.fileSummary.categories.filter(category => category.category === 'example-html'), [{
            category: 'example-html', indexedFiles: 1, filesWithComponentOccurrences: 0
        }]);
        assert.equal(npmArtifact.fileSummary.categories.find(category => category.category === 'typescript-declarations').indexedFiles, 1);
        if (expectedNote) {
            assert.match(zipArtifact.notes.join('\n'), expectedNote);
            assert(!Object.hasOwn(record, 'bundleEvidence'));
            assert.deepEqual(npmBom.components, []);
            assert.deepEqual(zipBom.components, []);
        } else {
            assert.equal(record.bundleEvidence.mapSha256, fixture.mapSha256);
            assert(record.bundleEvidence.attributedBytes > 0);
            for (const [bom, location] of [[npmBom, 'highcharts.js'], [zipBom, 'code/highcharts.js']]) {
                assert.equal(bom.components.length, 1);
                assert.equal(bom.components[0].name, path);
                assert.deepEqual(bom.components[0].evidence.occurrences, [{ location }]);
                assert.deepEqual(bom.dependencies, [{ ref: 'product', dependsOn: [bom.components[0]['bom-ref']] }]);
            }
        }
    });
}

test('a shared chart npm report combines verified sibling modules and preserves ZIP failures', async t => {
    const root = await mkdtemp(join(tmpdir(), 'published-charts-sbom-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const output = join(root, 'reports');
    await mkdir(output);
    await mkdir(join(root, 'code'));
    const version = '13.1.1';
    const shared = 'es-modules/Core/Shared.js';
    const stock = 'es-modules/Stock/Fixture.js';
    const maps = 'es-modules/Maps/Fixture.js';
    const coreFixture = await chartFixture(root, {
        entry: 'highcharts.js', title: 'Highcharts JS', version, modules: [shared]
    });
    const stockFixture = await chartFixture(root, {
        entry: 'highstock.js', title: 'Highcharts Stock', version, modules: [shared, stock]
    });
    const mapsFixture = await chartFixture(root, {
        entry: 'highmaps.js', title: 'Highcharts Maps', version, modules: [shared, maps], map: 'changed'
    });
    const archives = new Map([
        ['Highcharts', coreFixture.archive],
        ['Highcharts-Stock', stockFixture.archive],
        ['Highcharts-Maps', mapsFixture.archive]
    ]);
    t.mock.method(globalThis, 'fetch', async url => {
        const archive = archives.get(new URL(url).pathname.split('/').pop().replace(`-${version}.zip`, ''));
        return archive ? new Response(await readFile(join(root, archive))) : new Response(null, { status: 404 });
    });
    const release = chartRelease(version, [
        ...coreFixture.files, ...stockFixture.files, ...mapsFixture.files,
        ...[shared, stock, maps].map(path => [path, sha256(path)])
    ]);
    const keys = ['core', 'gantt', 'maps', 'stock'];
    const records = Object.fromEntries(keys.map(key => [key, { artifacts: [] }]));
    await analyzeRelease(keys, release, root, output, records);

    const [npmArtifact] = records.core.artifacts;
    for (const key of keys) {
        assert.equal(records[key].artifacts[0], npmArtifact);
    }
    const npmBom = await readBom(output, npmArtifact);
    assert.deepEqual(npmBom.components.map(({ name, evidence }) => [name, evidence.occurrences]), [
        [shared, [{ location: 'highcharts.js' }, { location: 'highstock.js' }]],
        [stock, [{ location: 'highstock.js' }]]
    ]);
    assert.deepEqual(npmBom.dependencies, [{
        ref: 'product', dependsOn: npmBom.components.map(component => component['bom-ref'])
    }]);
    assert.equal(npmArtifact.fileSummary.filesWithComponentOccurrences, 2);
    for (const [key, fixture, modules] of [['core', coreFixture, [shared]], ['stock', stockFixture, [shared, stock]]]) {
        const record = records[key];
        assert.equal(record.error, undefined);
        assert.equal(record.bundleEvidence.mapSha256, fixture.mapSha256);
        const zipBom = await readBom(output, record.artifacts[1]);
        assert.deepEqual(zipBom.components.map(component => component.name), modules);
    }
    assert.equal(records.maps.error, undefined);
    assert.equal(records.maps.bundleEvidence, undefined);
    assert.match(records.maps.artifacts[1].notes.join('\n'), /source map differs from SWC replay/u);
    assert.match(records.gantt.error, /HTTP 404/);
    assert.equal(records.gantt.artifacts.length, 1);
});
