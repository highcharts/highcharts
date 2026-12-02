/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { test } from 'node:test';
import gulp from 'gulp';
import zipStream from 'gulp-zip';
import scriptsMinify from '../libs/scripts-minify.js';
import { analyzeGridDashboards, analyzeGridDashboardsNpm, gridDashboardsEntryPaths } from './grid-dashboards.mjs';
import { analyzeRelease } from './published.mjs';
import { inspectZip } from './zip-archive.mjs';

const gridName = '@highcharts/grid-lite';
const entry = 'grid-lite.js';
const sourceEntry = 'grid-lite.src.js';
const mapEntry = 'grid-lite.js.map';
const globals = 'es-modules/Grid/Core/Globals.js';
const utilities = 'es-modules/Core/Utilities.js';

function sha256(value) {
    return createHash('sha256').update(value).digest('hex');
}

async function fixture(t, version, changeNpm = () => {}) {
    const root = await mkdtemp(join(tmpdir(), 'grid-sbom-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const source = `/**
 * @license Highcharts Grid v${version}
 * @module grid/grid-lite
 */
(function(root, factory) { root.Grid = factory(); })(this, () => {
/******/ (() => {
;// ./code/grid/${globals}
globalThis.gridFixture = globalThis.gridFixture + 'grid-lite.src.js';
;// ./code/grid/${utilities}
globalThis.utilityFixture = globalThis.utilityFixture + 10;
;// ./code/grid/es-modules/masters/grid-lite.src.js
globalThis.gridEmbed = '<script src="false-example.js"></script>';
/******/ })();
});`;
    const compiled = await scriptsMinify(source);
    const contents = new Map([
        [entry, compiled.code],
        [sourceEntry, source],
        [mapEntry, compiled.map],
        [globals, 'export const globals = {};'],
        [utilities, 'export const util = {};']
    ]);
    changeNpm(contents);
    const files = [...contents].map(([path, text]) => [path, sha256(text)]);
    const npm = {
        manifest: { name: gridName, version, main: entry },
        version,
        files,
        sha256: 'a'.repeat(64),
        entryText: new Map(gridDashboardsEntryPaths(gridName).map(path => [path, contents.get(path)]))
    };
    async function writeZip(changes = {}) {
        const input = join(root, 'input');
        for (const [path, text] of [
            ...[...contents].map(([member, bytes]) => ['code/' + member, bytes]),
            ['examples/demo/index.html',
                `<script src="https://cdn.jsdelivr.net/npm/@highcharts/grid-lite/grid-lite.js"></script>
                <script src="../../code/grid-lite.js"></script>
                <script src="../../code/highcharts.js?debug"></script>
                <script data-label="x > y" src="../../code/grid%2Dlite.js?one=1&amp;two=2"></script>
                <script src=" /grid-lite.js "></script>
                <textarea><script src="ignored.js"></script></textarea>
                <!-- <script src="ignored.js"></script> -->`],
            ...Object.entries(changes)
        ]) {
            const file = join(input, path);
            await mkdir(dirname(file), { recursive: true });
            await writeFile(file, text);
        }
        await pipeline(gulp.src('**', { cwd: input, base: input }), zipStream('grid.zip'), gulp.dest(root));
        return join(root, 'grid.zip');
    }
    async function analyze(changes) {
        return analyzeGridDashboards({ name: gridName, version, npm, zipPath: await writeZip(changes) });
    }
    return { root, npm, analyze, writeZip };
}

test('attributes matched Grid source and records shipped example scripts', async t => {
    const { analyze, npm } = await fixture(t, '3.2.1');
    const report = await analyze({ 'code/zip-only.js': 'void 0;' });
    assert.equal(report.zip.npmComparison.matchingCodeFiles, 5);
    assert.deepEqual(report.zip.npmComparison.zipOnlyCode, ['code/zip-only.js']);
    assert.deepEqual(report.npmDetails.bundles, [{
        path: 'grid-lite.src.js',
        minifiedSourceMap: 'grid-lite.js.map',
        modules: [globals, utilities]
    }]);
    assert.deepEqual(report.zip.bundles, [{
        path: 'code/grid-lite.src.js',
        minifiedSourceMap: 'code/grid-lite.js.map',
        modules: ['code/' + globals, 'code/' + utilities]
    }]);
    assert.deepEqual(report.zip.exampleScripts.map(script => script.status),
        ['external', 'shipped', 'outside-archive', 'shipped', 'outside-archive']);
    assert(report.zip.exampleScripts.every(script => script.path === 'examples/demo/index.html'));
    assert.equal(report.zip.exampleScripts[3].reference, '../../code/grid%2Dlite.js?one=1&two=2');
    const grid = report.zip.components.find(component => component['bom-ref'] === 'highsoft-source:Grid');
    assert.deepEqual(grid.evidence.occurrences, [
        { location: 'code/es-modules/Grid/Core/Globals.js' },
        { location: 'code/grid-lite.src.js' }
    ]);
    for (const [prefix, details] of [['', report.npmDetails], ['code/', report.zip]]) {
        const { bundleEvidence } = details;
        const digests = new Map(npm.files);
        assert.equal(bundleEvidence.entrySha256, digests.get(entry));
        assert.equal(bundleEvidence.sourceSha256, digests.get(sourceEntry));
        assert.equal(bundleEvidence.mapSha256, digests.get(mapEntry));
        assert.equal(bundleEvidence.swcVersion, scriptsMinify.swcVersion);
        assert.equal(bundleEvidence.bundleBytes, Buffer.byteLength(npm.entryText.get(entry)));
        assert(bundleEvidence.attributedBytes > 0);
        assert(bundleEvidence.unattributedBytes > 0);
        assert.equal(bundleEvidence.attributedBytes + bundleEvidence.unattributedBytes, bundleEvidence.bundleBytes);
        assert.deepEqual(bundleEvidence.modules.map(module => [module.path, module.packedSha256]),
            [utilities, globals].map(path => [path, digests.get(path)]));
        const components = details.components.filter(component => component.type === 'file');
        assert.deepEqual(components.map(component => component.name), [utilities, globals]);
        const [{ dependsOn }] = details.dependencies;
        for (const component of components) {
            assert.deepEqual(component.evidence.occurrences, [{ location: prefix + entry }]);
            assert(dependsOn.includes(component['bom-ref']));
        }
    }
});

test('does not reuse npm evidence for an unmatched ZIP member', async t => {
    const { analyze } = await fixture(t, '3.2.1');
    const { npmDetails, zip } = await analyze({ 'code/grid-lite.src.js': 'changed source bytes' });
    assert.deepEqual(zip.npmComparison.changedCode, ['code/grid-lite.src.js']);
    assert.deepEqual(zip.bundles, []);
    assert(npmDetails.bundleEvidence.attributedBytes > 0);
    assert(!Object.hasOwn(zip, 'bundleEvidence'));
    assert.match(zip.notes.join('\n'), /unmatched code\/grid-lite\.src\.js/u);
    assert(zip.components.every(component => component.evidence.occurrences
        .every(occurrence => occurrence.location !== 'code/grid-lite.src.js')));
});

test('rejects a ZIP whose main entry differs from the npm entry', async t => {
    const { analyze } = await fixture(t, '3.2.1');
    await assert.rejects(analyze({ 'code/grid-lite.js': 'different entry' }), /ZIP entry differs from npm/u);
});

test('leaves bytes for a changed ZIP module unattributed', async t => {
    const { analyze } = await fixture(t, '3.2.1');
    const { npmDetails, zip } = await analyze({ ['code/' + globals]: 'export const changed = true;' });
    assert.deepEqual(zip.npmComparison.changedCode, ['code/' + globals]);
    assert.deepEqual(zip.bundleEvidence.modules.map(module => module.path), [utilities]);
    const globalsBytes = npmDetails.bundleEvidence.modules.find(module => module.path === globals).attributedBytes;
    assert.equal(zip.bundleEvidence.attributedBytes, npmDetails.bundleEvidence.attributedBytes - globalsBytes);
    assert.equal(zip.bundleEvidence.unattributedBytes, npmDetails.bundleEvidence.unattributedBytes + globalsBytes);
    assert(!zip.components.some(component => component.type === 'file' && component.name === globals));
});

for (const [scenario, changeNpm, npmError, zipError] of [
    ['changed entry', contents => contents.set(entry, contents.get(entry) + 'void 0;'),
        /entry differs from SWC replay/u, /matching npm inputs have no verified replay/u],
    ['stale mappings', contents => {
        const map = JSON.parse(contents.get(mapEntry));
        // The embedded source still matches. Only the generated mapping has changed.
        map.mappings = map.mappings.slice(0, map.mappings.lastIndexOf(','));
        contents.set(mapEntry, JSON.stringify(map));
    }, /source map differs from SWC replay/u, /matching npm inputs have no verified replay/u],
    ['missing map', contents => contents.delete(mapEntry), /missing .*\.js\.map/iu, /missing .*\.js\.map/iu]
]) {
    test(`retains partial Grid Lite inventories with ${scenario}`, async t => {
        const { analyze } = await fixture(t, '3.2.1', changeNpm);
        const { npmDetails, zip } = await analyze();
        assert.deepEqual(zip.npmComparison.changedCode, []);
        for (const [details, error] of [[npmDetails, npmError], [zip, zipError]]) {
            assert(!Object.hasOwn(details, 'bundleEvidence'));
            assert.match(details.notes.join('\n'), error);
            assert(details.components.some(component => component['bom-ref'] === 'highsoft-source:Grid'));
            assert(!details.components.some(component => component.type === 'file'));
        }
    });
}

for (const version of ['3.2.1', '3.2.0']) {
    test(`writes published Grid Lite ${version} attribution for each verified archive`, async t => {
        const { root, npm, writeZip } = await fixture(t, version);
        const output = join(root, 'reports');
        const zipBytes = await readFile(await writeZip());
        await mkdir(output);
        t.mock.method(globalThis, 'fetch', async () => new Response(zipBytes));
        const record = { artifacts: [] };
        await analyzeRelease(['grid-lite'], { npm }, root, output, { 'grid-lite': record });

        if (version === '3.2.0') {
            assert.match(record.error, /Published ZIP SHA-256 mismatch/u);
            assert.deepEqual(record.artifacts.map(artifact => artifact.channel), ['npm']);
        } else {
            assert(!Object.hasOwn(record, 'error'));
            assert.deepEqual(record.artifacts.map(artifact => artifact.channel), ['npm', 'zip']);
        }
        for (const artifact of record.artifacts) {
            assert.equal(artifact.coverage, 'partial');
            assert(artifact.bundleEvidence.attributedBytes > 0);
            assert.equal(artifact.bundleEvidence.mapSha256, new Map(npm.files).get(mapEntry));
            const bom = JSON.parse(await readFile(join(output, artifact.sbom), 'utf8'));
            const component = bom.components.find(candidate => candidate.name === globals);
            const location = artifact.channel === 'zip' ? 'code/' + entry : entry;
            assert.deepEqual(component.evidence.occurrences, [{ location }]);
        }
    });
}

test('recognizes older Dashboards release banners and checks any module tag', async () => {
    const name = '@highcharts/dashboards';
    const version = '3.2.0';
    const dashboardEntry = 'dashboards.js';
    const entryText = new Map();
    const npm = {
        manifest: { name, version, main: dashboardEntry },
        files: [[dashboardEntry, 'a'.repeat(64)]],
        entryText
    };
    function analyze(tag = '', bannerVersion = version) {
        entryText.set(dashboardEntry, `/**\n * Highcharts Dashboards v${bannerVersion}\n${tag} */\nvoid 0;`);
        return analyzeGridDashboardsNpm({ name, version, npm });
    }
    assert.deepEqual((await analyze()).bundles, []);
    const tagged = await analyze(' * @module dashboards/dashboards\n');
    assert.deepEqual(tagged.bundles, []);
    assert(!Object.hasOwn(tagged, 'bundleEvidence'));
    await assert.rejects(analyze(' * @module grid/grid-lite\n'), /release banner module/u);
    await assert.rejects(analyze('', '3.2.1'), /release banner version/u);
});

test('checks ZIP paths even for members excluded from hashing', async t => {
    const root = await mkdtemp(join(tmpdir(), 'sbom-zip-paths-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, 'one.js'), 'first');
    await writeFile(join(root, 'two.js'), 'second');
    await pipeline(gulp.src('*.js', { cwd: root, base: root }), zipStream('fixture.zip'), gulp.dest(root));
    const file = join(root, 'fixture.zip');
    const original = await readFile(file);
    for (const [name, error] of [
        ['../a.b', /invalid relative path/u],
        ['two.js', /Duplicate ZIP entry/u]
    ]) {
        const bytes = Buffer.from(original);
        // Adjust the name in both ZIP headers without changing record offsets.
        for (let offset = bytes.indexOf('one.js'); offset !== -1; offset = bytes.indexOf('one.js', offset + 6)) {
            bytes.write(name, offset);
        }
        await writeFile(file, bytes);
        await assert.rejects(inspectZip(file, { include: () => false }), error);
    }
});
