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

const entry = 'grid-lite.js';
const sourceEntry = 'grid-lite.src.js';
const mapEntry = 'grid-lite.js.map';
const globals = 'es-modules/Grid/Core/Globals.js';
const utilities = 'es-modules/Core/Utilities.js';
const layoutEntry = 'modules/layout.js';
const layoutModule = 'es-modules/Dashboards/Layout/Layout.js';
const mathEntry = 'modules/math-modifier.js';
const mathModule = 'es-modules/Data/Modifiers/MathModifier.js';
const dashboardsModules = [[layoutEntry, layoutModule], [mathEntry, mathModule]];
const externalLiteral = 'external-layout-fixture'.repeat(12);
const products = {
    'grid-lite': {
        title: 'Highcharts Grid',
        zipProduct: 'Highcharts-Grid-Lite',
        group: 'Grid',
        pinned: '3.2.0',
        unpinned: '3.2.1',
        modulePath: globals
    },
    'grid-pro': {
        title: 'Highcharts Grid Pro',
        zipProduct: 'Highcharts-Grid-Pro',
        group: 'Grid',
        pinned: '3.2.0',
        unpinned: '3.2.1',
        modulePath: globals
    },
    dashboards: {
        title: 'Highcharts Dashboards',
        zipProduct: 'Highcharts-Dashboards',
        group: 'Dashboards',
        pinned: '4.2.3',
        unpinned: '4.2.4',
        modulePath: 'es-modules/Dashboards/Board.js'
    }
};

function sha256(value) {
    return createHash('sha256').update(value).digest('hex');
}

function mockPublishedZip(t, product, version, bytes) {
    const filename = `${products[product].zipProduct}-${version}.zip`;
    const zipUrl = `https://code.highcharts.com/zips/${filename}`;
    const digest = createHash('sha512').update(bytes).digest('hex');
    t.mock.method(globalThis, 'fetch', async url => {
        switch (String(url)) {
            case zipUrl:
                return new Response(bytes);
            case zipUrl + '.sha512':
                return new Response(`${digest}  ${filename}\n`);
            case 'https://code.highcharts.com/products.json':
                return Response.json({});
            default:
                throw new Error(`Unexpected fixture URL ${url}`);
        }
    });
}

function staleMappings(mapText) {
    const map = JSON.parse(mapText);
    // Preserve the embedded source and change only the generated mapping.
    map.mappings = map.mappings.slice(0, map.mappings.lastIndexOf(','));
    return JSON.stringify(map);
}

async function fixture(t, version, { product = 'grid-lite', changeNpm = () => {} } = {}) {
    const root = await mkdtemp(join(tmpdir(), 'grid-sbom-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const name = `@highcharts/${product}`;
    const [entryPath, sourcePath, mapPath] = gridDashboardsEntryPaths(name);
    const { title, group, modulePath } = products[product];
    const sourceRoot = group.toLowerCase();
    const source = `/**
 * @license ${title} v${version}
 * @module ${sourceRoot}/${product}
 */
(function(root, factory) { root.Grid = factory(); })(this, () => {
/******/ (() => {
;// ./code/${sourceRoot}/${modulePath}
globalThis.gridFixture = globalThis.gridFixture + '${sourcePath}';
;// ./code/${sourceRoot}/${utilities}
globalThis.utilityFixture = globalThis.utilityFixture + 10;
;// ./code/${sourceRoot}/es-modules/masters/${sourcePath}
globalThis.gridEmbed = '<script src="false-example.js"></script>';
/******/ })();
});`;
    const compiled = await scriptsMinify(source);
    const contents = new Map([
        [entryPath, compiled.code],
        [sourcePath, source],
        [mapPath, compiled.map],
        [modulePath, 'export const fixture = {};'],
        [utilities, 'export const util = {};']
    ]);
    changeNpm(contents, entryPath, mapPath);
    const files = [...contents].map(([path, text]) => [path, sha256(text)]);
    const npm = {
        manifest: { name, version, main: entryPath },
        version,
        files,
        sha256: 'a'.repeat(64),
        entryText: new Map(gridDashboardsEntryPaths(name).map(path => [path, contents.get(path)]))
    };
    async function writeZip(changes = {}) {
        const input = join(root, 'input');
        for (const [path, text] of [
            ...[...contents].map(([member, bytes]) => ['code/' + member, bytes]),
            ['examples/demo/index.html',
                `<script src="https://cdn.jsdelivr.net/npm/${name}/${entryPath}"></script>
                <script src="../../code/${entryPath}"></script>
                <script src="../../code/highcharts.js?debug"></script>
                <script data-label="x > y" src="../../code/${entryPath.replace('-', '%2D')}?one=1&amp;two=2"></script>
                <script src=" /${entryPath} "></script>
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
        return analyzeGridDashboards({ name, version, npm, zipPath: await writeZip(changes) });
    }
    return { root, npm, analyze, writeZip };
}

async function dashboardsModulesFixture(t, changeNpm = () => {}) {
    const sources = {
        'modules/layout': `
;// ./code/dashboards/${products.dashboards.modulePath}
globalThis.boardFixture = globalThis.boardFixture + 1;
// EXTERNAL MODULE: external {"commonjs":["fixture-external"]}
globalThis.externalFixture('${externalLiteral}');
globalThis.externalFixture('external-end');
;// ./code/dashboards/${layoutModule}
globalThis.layoutFixture = globalThis.layoutFixture + 1;
/******/`,
        'modules/math-modifier': `
;// ./code/dashboards/${products.dashboards.modulePath}
globalThis.boardFixture = globalThis.boardFixture + 1;
;// ./code/dashboards/${mathModule}
globalThis.mathFixture = globalThis.mathFixture + 1;
/******/`
    };
    const files = new Map([
        [layoutModule, 'export const layoutFixture = 1;'],
        [mathModule, 'export const mathFixture = 1;']
    ]);
    for (const [stem, source] of Object.entries(sources)) {
        const compiled = await scriptsMinify(source);
        files.set(stem + '.src.js', source);
        files.set(stem + '.js', compiled.code);
        files.set(stem + '.js.map', compiled.map);
    }
    changeNpm(files);
    return fixture(t, products.dashboards.unpinned, {
        product: 'dashboards',
        changeNpm(contents) {
            for (const [path, bytes] of files) {
                contents.set(path, bytes);
            }
        }
    });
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

for (const [product, { group, pinned, unpinned, modulePath }] of Object.entries(products)) {
    test(`${product} does not reuse npm evidence for an unmatched ZIP member`, async t => {
        const { analyze } = await fixture(t, unpinned, { product });
        const changedSource = `code/${product}.src.js`;
        const { npmDetails, zip } = await analyze({ [changedSource]: 'changed source bytes' });
        assert.deepEqual(zip.npmComparison.changedCode, [changedSource]);
        assert.deepEqual(zip.bundles, []);
        assert(npmDetails.bundleEvidence.attributedBytes > 0);
        assert(!Object.hasOwn(zip, 'bundleEvidence'));
        assert(zip.notes.some(note => note.includes('unmatched ' + changedSource)));
        assert(zip.components.every(component => component.evidence.occurrences
            .every(occurrence => occurrence.location !== changedSource)));
    });

    test(`${product} rejects a ZIP whose main entry differs from the npm entry`, async t => {
        const { analyze } = await fixture(t, unpinned, { product });
        await assert.rejects(analyze({ [`code/${product}.js`]: 'different entry' }), /ZIP entry differs from npm/u);
    });

    test(`${product} leaves bytes for a changed ZIP module unattributed`, async t => {
        const { analyze } = await fixture(t, unpinned, { product });
        const { npmDetails, zip } = await analyze({ ['code/' + modulePath]: 'export const changed = true;' });
        assert.deepEqual(zip.npmComparison.changedCode, ['code/' + modulePath]);
        assert.deepEqual(zip.bundleEvidence.modules.map(module => module.path), [utilities]);
        const changedBytes = npmDetails.bundleEvidence.modules.find(module => module.path === modulePath).attributedBytes;
        assert.equal(zip.bundleEvidence.attributedBytes, npmDetails.bundleEvidence.attributedBytes - changedBytes);
        assert.equal(zip.bundleEvidence.unattributedBytes, npmDetails.bundleEvidence.unattributedBytes + changedBytes);
        assert(!zip.components.some(component => component.type === 'file' && component.name === modulePath));
    });

    for (const [scenario, changeNpm, npmError, zipError] of [
        ['changed entry', (contents, entryPath) => contents.set(entryPath, contents.get(entryPath) + 'void 0;'),
            /entry differs from SWC replay/u, /matching npm inputs have no verified replay/u],
        ['stale mappings', (contents, entryPath, mapPath) => contents.set(mapPath, staleMappings(contents.get(mapPath))),
            /source map differs from SWC replay/u, /matching npm inputs have no verified replay/u],
        ['missing map', (contents, entryPath, mapPath) => contents.delete(mapPath),
            /missing .*\.js\.map/iu, /missing .*\.js\.map/iu]
    ]) {
        test(`retains partial ${product} inventories with ${scenario}`, async t => {
            const { analyze } = await fixture(t, unpinned, { product, changeNpm });
            const { npmDetails, zip } = await analyze();
            assert.deepEqual(zip.npmComparison.changedCode, []);
            for (const [details, error] of [[npmDetails, npmError], [zip, zipError]]) {
                assert(!Object.hasOwn(details, 'bundleEvidence'));
                assert.match(details.notes.join('\n'), error);
                assert(details.components.some(component => component['bom-ref'] === `highsoft-source:${group}`));
                assert(!details.components.some(component => component.type === 'file'));
            }
        });
    }

    for (const version of [unpinned, pinned]) {
        test(`writes published ${product} ${version} attribution for each verified archive`, async t => {
            const { root, npm, writeZip } = await fixture(t, version, { product });
            const output = join(root, 'reports');
            const zipBytes = await readFile(await writeZip());
            await mkdir(output);
            mockPublishedZip(t, product, version, zipBytes);
            const record = { artifacts: [] };
            await analyzeRelease([product], { npm }, root, output, { [product]: record });

            if (version === pinned) {
                assert.match(record.error, /Published ZIP SHA-256 mismatch/u);
                assert.deepEqual(record.artifacts.map(artifact => artifact.channel), ['npm']);
            } else {
                assert(!Object.hasOwn(record, 'error'));
                assert.deepEqual(record.artifacts.map(artifact => artifact.channel), ['npm', 'zip']);
            }
            const digests = new Map(npm.files);
            const entryPath = npm.manifest.main;
            for (const artifact of record.artifacts) {
                assert.equal(artifact.coverage, 'partial');
                assert(artifact.bundleEvidence.attributedBytes > 0);
                assert.equal(artifact.bundleEvidence.entrySha256, digests.get(entryPath));
                assert.equal(artifact.bundleEvidence.mapSha256, digests.get(entryPath + '.map'));
                const bom = JSON.parse(await readFile(join(output, artifact.sbom), 'utf8'));
                const component = bom.components.find(candidate => candidate.name === modulePath);
                const location = artifact.channel === 'zip' ? 'code/' + entryPath : entryPath;
                assert.deepEqual(component.evidence.occurrences, [{ location }]);
            }
        });
    }
}

test('writes independent Dashboards module evidence and merges occurrences in both reports', async t => {
    const { root, npm, writeZip } = await dashboardsModulesFixture(t);
    const output = join(root, 'reports');
    const zipBytes = await readFile(await writeZip());
    await mkdir(output);
    mockPublishedZip(t, 'dashboards', npm.version, zipBytes);
    const record = { artifacts: [] };
    await analyzeRelease(['dashboards'], { npm }, root, output, { dashboards: record });

    assert(!Object.hasOwn(record, 'error'));
    assert.deepEqual(record.artifacts.map(artifact => artifact.channel), ['npm', 'zip']);
    const digests = new Map(npm.files);
    const sharedModule = products.dashboards.modulePath;
    for (const artifact of record.artifacts) {
        const prefix = artifact.channel === 'zip' ? 'code/' : '';
        const { bundleEvidence, additionalBundleEvidence } = artifact;
        assert.equal(artifact.coverage, 'partial');
        assert.equal(bundleEvidence.entrySha256, digests.get('dashboards.js'));
        assert(npm.entryText.get(layoutEntry).includes(externalLiteral));
        assert(additionalBundleEvidence[layoutEntry].unattributedBytes >= Buffer.byteLength(externalLiteral));
        assert.deepEqual(Object.keys(additionalBundleEvidence), dashboardsModules.map(([moduleEntry]) => moduleEntry));

        const bom = JSON.parse(await readFile(join(output, artifact.sbom), 'utf8'));
        const refs = bom.components.map(component => component['bom-ref']);
        const [{ ref, dependsOn }] = bom.dependencies;
        assert.equal(ref, 'product');
        assert.equal(new Set(refs).size, refs.length);
        assert.equal(dependsOn.length, refs.length);
        assert.deepEqual(new Set(dependsOn), new Set(refs));
        const shared = bom.components.find(component => component.name === sharedModule);
        assert.deepEqual(shared.evidence.occurrences,
            ['dashboards.js', layoutEntry, mathEntry].map(path => ({ location: prefix + path })));
        for (const [moduleEntry, modulePath] of dashboardsModules) {
            const evidence = additionalBundleEvidence[moduleEntry];
            const moduleSource = moduleEntry.replace(/\.js$/u, '.src.js');
            assert.equal(evidence.entrySha256, digests.get(moduleEntry));
            assert.equal(evidence.mapSha256, digests.get(moduleEntry + '.map'));
            assert.equal(evidence.sourceSha256, digests.get(moduleSource));
            assert(evidence.attributedBytes > 0);
            assert.equal(evidence.attributedBytes + evidence.unattributedBytes, evidence.bundleBytes);
            const moduleDigests = [sharedModule, modulePath].sort().map(path => [path, digests.get(path)]);
            assert.deepEqual(evidence.modules.map(module => [module.path, module.packedSha256]), moduleDigests);
            const component = bom.components.find(candidate => candidate.name === modulePath);
            assert.deepEqual(component.evidence.occurrences, [{ location: prefix + moduleEntry }]);
            const bundle = artifact.bundles.find(candidate => candidate.path === prefix + moduleSource);
            assert.equal(bundle.minifiedSourceMap, prefix + moduleEntry + '.map');
            assert.deepEqual(bundle.modules, [prefix + sharedModule, prefix + modulePath]);
        }
    }
});

for (const [moduleEntry, modulePath] of dashboardsModules) {
    const retainedEntry = moduleEntry === layoutEntry ? mathEntry : layoutEntry;
    const mapPath = moduleEntry + '.map';
    for (const [scenario, changeNpm, error] of [
        ['changed entry', files => files.set(moduleEntry, files.get(moduleEntry) + 'void 0;'),
            /entry differs from SWC replay/u],
        ['stale mapping', files => files.set(mapPath, staleMappings(files.get(mapPath))),
            /source map differs from SWC replay/u]
    ]) {
        test(`preserves other Dashboards attribution with a ${scenario} for ${moduleEntry}`, async t => {
            const { analyze, npm } = await dashboardsModulesFixture(t, changeNpm);
            const { npmDetails, zip } = await analyze();
            assert.deepEqual(zip.npmComparison.changedCode, []);
            assert(npmDetails.notes.some(note => note.includes(moduleEntry) && error.test(note)));
            assert(zip.notes.some(note => note.includes('code/' + moduleEntry) &&
                note.includes('matching npm inputs have no verified replay')));
            const digests = new Map(npm.files);
            for (const [prefix, details] of [['', npmDetails], ['code/', zip]]) {
                assert.equal(details.bundleEvidence.entrySha256, digests.get('dashboards.js'));
                assert(details.bundleEvidence.attributedBytes > 0);
                assert(!details.additionalBundleEvidence?.[moduleEntry]);
                assert.equal(details.additionalBundleEvidence[retainedEntry].entrySha256, digests.get(retainedEntry));
                const fileComponents = details.components.filter(component => component.type === 'file');
                assert(!fileComponents.some(component => component.name === modulePath));
                const shared = fileComponents.find(component => component.name === products.dashboards.modulePath);
                assert.deepEqual(shared.evidence.occurrences,
                    ['dashboards.js', retainedEntry].map(path => ({ location: prefix + path })));
            }
        });
    }

    for (const path of [moduleEntry, mapPath]) {
        test(`keeps other attribution when ZIP ${path} differs`, async t => {
            const { analyze } = await dashboardsModulesFixture(t);
            const zipPath = 'code/' + path;
            const { npmDetails, zip } = await analyze({ [zipPath]: 'different bytes' });
            assert.deepEqual(zip.npmComparison.changedCode, [zipPath]);
            assert.deepEqual(zip.bundleEvidence, npmDetails.bundleEvidence);
            assert(npmDetails.additionalBundleEvidence[moduleEntry].attributedBytes > 0);
            assert(!zip.additionalBundleEvidence?.[moduleEntry]);
            assert.deepEqual(zip.additionalBundleEvidence[retainedEntry], npmDetails.additionalBundleEvidence[retainedEntry]);
            assert(zip.notes.some(note => note.includes('unmatched ' + zipPath)));
            assert(!zip.components.some(component => component.type === 'file' && component.name === modulePath));
        });
    }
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
