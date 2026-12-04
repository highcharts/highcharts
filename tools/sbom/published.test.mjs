/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import gulp from 'gulp';
import zip from 'gulp-zip';
import tar from 'tar-stream';

import scriptsMinify from '../libs/scripts-minify.js';
import { observeCoreEsm } from './core-esm-graph.mjs';
import { analyzeRelease, readPublishedTarball } from './published.mjs';

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

function sha512(bytes) {
    return createHash('sha512').update(bytes).digest('hex');
}

function mockPublishedZips(t, root, archives) {
    t.mock.method(globalThis, 'fetch', async url => {
        const { pathname } = new URL(url);
        assert.equal(String(url), `https://code.highcharts.com${pathname}`);
        if (pathname === '/products.json') {
            return Response.json({});
        }
        const zipPath = pathname.replace(/\.sha512$/u, '');
        const archive = archives.get(zipPath);
        if (!archive) {
            return new Response(null, { status: 404 });
        }
        const bytes = await readFile(join(root, archive));
        return new Response(pathname === zipPath ? bytes : `${sha512(bytes)}  ${basename(zipPath)}\n`);
    });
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

test('published ZIP checksum evidence binds the archive bytes and exact URL', async t => {
    const root = await mkdtemp(join(tmpdir(), 'published-zip-checksum-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await mkdir(join(root, 'code'));
    const version = '13.1.1';
    const module = 'es-modules/Core/Fixture.js';
    const fixture = await chartFixture(root, { entry: 'highcharts.js', title: 'Highcharts JS', version, modules: [module] });
    const release = chartRelease(version, [...fixture.files, [module, sha256('export {};')]]);
    const bytes = await readFile(join(root, fixture.archive));
    const digest = sha512(bytes);
    const zipName = `Highcharts-${version}.zip`;
    const zipUrl = `https://code.highcharts.com/zips/${zipName}`;
    const checksumUrl = zipUrl + '.sha512';
    const catalogUrl = 'https://code.highcharts.com/products.json';
    const checksumLine = `${digest}  ${zipName}\n`;
    const staleDigest = '0'.repeat(128);
    const verified = { status: 'verified', url: checksumUrl, sha512: digest };
    const matchingCatalog = { status: 'verified', url: catalogUrl, sha512: digest };
    function unavailable(status) {
        return { status: 'unavailable', url: checksumUrl, httpStatus: status };
    }
    function catalog(url, checksum) {
        return { Highcharts: { nr: version, zipURL: url, zipSha512: checksum } };
    }
    const scenarios = {
        match: { proof: verified },
        'stale digest': { line: `${staleDigest}  ${zipName}\n`, error: /checksum mismatch for/u },
        'wrong filename': { line: `${digest}  Other.zip\n`, error: /Invalid ZIP checksum/u },
        'multiple checksum lines': { line: checksumLine.repeat(2), error: /(?:Invalid ZIP checksum|Response exceeds)/u },
        'forbidden sidecar': { status: 403, proof: unavailable(403) },
        'missing sidecar': { status: 404, proof: unavailable(404) },
        'sidecar server error': { status: 500, error: /HTTP 500/u },
        'matching catalog': { manifest: catalog(zipUrl, digest), proof: { ...verified, catalog: matchingCatalog } },
        'catalog without sidecar': {
            status: 404, manifest: catalog(zipUrl, digest), proof: { ...unavailable(404), catalog: matchingCatalog }
        },
        'conflicting catalog': { manifest: catalog(zipUrl, staleDigest), error: /checksum mismatch in products\.json/u },
        'malformed catalog digest': { manifest: catalog(zipUrl, 'malformed'), error: /Invalid ZIP checksum in products\.json/u },
        'legacy catalog without digest': { manifest: catalog(zipUrl), proof: verified },
        'same-version catalog URL differs': { manifest: catalog(zipUrl + '?alias', staleDigest), proof: verified }
    };

    for (const [name, { status = 200, line = checksumLine, manifest = {}, proof, error }] of Object.entries(scenarios)) {
        await t.test(name, async caseContext => {
            const output = await mkdtemp(join(root, 'result-'));
            caseContext.mock.method(globalThis, 'fetch', async url => {
                switch (String(url)) {
                    case zipUrl:
                        return new Response(bytes);
                    case checksumUrl:
                        return new Response(status === 200 ? line : null, { status });
                    case catalogUrl:
                        return Response.json(manifest);
                    default:
                        throw new Error(`Unexpected fixture URL ${url}`);
                }
            });

            const record = { artifacts: [] };
            await analyzeRelease(['core'], release, output, output, { core: record });
            assert.equal(record.artifacts[0].channel, 'npm');
            if (error) {
                assert.match(record.error, error);
                assert.equal(record.artifacts.length, 1);
                return;
            }
            assert(!Object.hasOwn(record, 'error'));
            assert.equal(record.artifacts.length, 2);
            const [, artifact] = record.artifacts;
            assert.equal(artifact.channel, 'zip');
            assert.equal(artifact.sha256, sha256(bytes));
            assert.deepEqual(artifact.publisherChecksum, proof);
        });
    }
});

test('published Core npm retains verified CSS references when the peer ZIP is unavailable', async t => {
    const directory = await mkdtemp(join(tmpdir(), 'published-core-css-'));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const output = join(directory, 'reports');
    await mkdir(output);
    const file = join(directory, 'release.tgz');
    const manifest = { name: 'highcharts', version: '13.1.1' };
    const paths = {
        'package.json': JSON.stringify(manifest),
        'css/theme.css': '@import "base.css"; @import "https://fonts.example.net/theme.css";',
        'css/base.css': '.icon { background: url("../img/icon.svg"); }',
        'img/icon.svg': '<svg/>'
    };
    const pack = tar.pack();
    const contents = buffer(pack);
    for (const [path, data] of Object.entries(paths)) {
        pack.entry({ name: 'package/' + path }, data);
    }
    pack.finalize();
    const bytes = gzipSync(await contents);
    await writeFile(file, bytes);
    const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
    const npm = await readPublishedTarball({ file, ...manifest, integrity, scanCoreEsm: true });
    assert.deepEqual([...npm.stylesheetMembers.keys()], ['css/theme.css', 'css/base.css']);
    t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
    const record = { artifacts: [] };
    await analyzeRelease(['core'], { npm, integrity, url: 'https://registry.npmjs.org/highcharts/-/highcharts-13.1.1.tgz' },
        directory, output, { core: record });
    assert.match(record.error, /HTTP 404/u);
    const [artifact] = record.artifacts;
    assert.deepEqual(artifact.stylesheetEvidence.map(({ path }) => path), ['css/base.css', 'css/theme.css']);
    const bom = await readBom(output, artifact);
    const graph = new Map(bom.dependencies.map(({ ref, dependsOn }) => [ref, dependsOn]));
    assert.equal(bom.components.length, 3);
    assert.deepEqual(graph.get('highcharts:file:css/theme.css'), ['highcharts:file:css/base.css']);
    assert.deepEqual(graph.get('highcharts:file:css/base.css'), ['highcharts:file:img/icon.svg']);
    const stylesheet = bom.components.find(component => component.name === 'css/theme.css');
    assert.deepEqual(stylesheet.externalReferences.map(({ url }) => url), ['https://fonts.example.net/theme.css']);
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
        const moduleBytes = 'export const fixture = 1;';
        const zipFiles = {
            ['code/' + path]: moduleBytes,
            'code/es5/highcharts.js': 'legacy JS',
            'code/es5/es-modules/stale.js': 'var __assign = (this && this.__assign) || function () { return 42; };',
            'code/esm/highcharts.js': 'not valid JavaScript syntax',
            'code/lib/other.js': 'unmatched supplier JS',
            'examples/demo/index.html': '<script src="../../code/highcharts.js"></script>',
            'graphics/icon.svg': '<svg/>'
        };
        const fixture = await chartFixture(root, {
            entry: 'highcharts.js', title: 'Highcharts JS', version, modules: [path], map: scenario, zipFiles
        });
        mockPublishedZips(t, root, new Map([[`/zips/Highcharts-${version}.zip`, fixture.archive]]));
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
        assert.equal(record.archiveBundleEvidence.mappedZipEntries, occurrenceFiles);
        assert.equal(record.archiveBundleEvidence.mappedNpmEntries, occurrenceFiles);
        for (const [artifact, files, bom] of [[npmArtifact, npmIndex, npmBom], [zipArtifact, zipIndex, zipBom]]) {
            const { categories, indexedFiles, filesWithComponentOccurrences } = artifact.fileSummary;
            assert.equal(indexedFiles, files.length);
            assert.equal(categories.reduce((sum, category) => sum + category.indexedFiles, 0), files.length);
            assert.equal(filesWithComponentOccurrences, artifact.channel === 'zip' ? 4 : occurrenceFiles);
            assert.deepEqual(categories.find(category => category.category === 'entry-javascript'), {
                category: 'entry-javascript', indexedFiles: 1,
                filesWithComponentOccurrences: artifact.channel === 'zip' ? 1 : occurrenceFiles
            });
            assert.deepEqual(categories.find(category => category.category === 'standalone-esm'), {
                category: 'standalone-esm', indexedFiles: 1, filesWithComponentOccurrences: Number(artifact.channel === 'zip')
            });
            assert.equal(bom.compositions[0].aggregate, 'incomplete');
            assert.equal(new Date(bom.metadata.timestamp).toISOString(), bom.metadata.timestamp);
            assert.equal(bom.metadata.tools.components[0].name, 'Highcharts published product SBOM generator');
        }
        assert.deepEqual(zipArtifact.fileSummary.categories.filter(category => category.category === 'example-html'), [{
            category: 'example-html', indexedFiles: 1, filesWithComponentOccurrences: 1
        }]);
        assert(!Object.hasOwn(npmArtifact, 'exampleEvidence'));
        assert(!Object.hasOwn(npmArtifact, 'compilerHelperEvidence'));
        assert.deepEqual(zipArtifact.exampleEvidence.totals, {
            pages: 1, inlineScripts: 0, shippedReferences: 1, externalReferences: 0, unresolvedReferences: 0
        });
        assert.equal(zipArtifact.exampleEvidence.pages[0].references[0].target, 'code/highcharts.js');
        assert.deepEqual(zipBom.dependencies.find(({ ref }) => ref === 'highcharts:example:examples/demo/index.html')
            .dependsOn, ['highcharts:file:code/highcharts.js']);
        assert.deepEqual(zipArtifact.compilerHelperEvidence, {
            files: [],
            unavailable: [{ path: 'code/es5/es-modules/stale.js', reason: 'Unmatched compiler helpers: __assign.' }]
        });
        assert.deepEqual(zipArtifact.esmDependencyEvidence.unavailable, [{
            path: 'code/esm/highcharts.js', reason: 'Could not parse the shipped module.'
        }]);
        assert.equal(npmArtifact.fileSummary.categories.find(category => category.category === 'typescript-declarations').indexedFiles, 1);
        const zipModule = zipBom.components.find(component => component.name === path);
        assert.deepEqual(zipModule.evidence.occurrences, [
            ...(expectedNote ? [] : [{ location: 'code/highcharts.js' }]), { location: 'code/' + path }
        ]);
        if (expectedNote) {
            assert.match(zipArtifact.notes.join('\n'), expectedNote);
            assert(!Object.hasOwn(record, 'bundleEvidence'));
            assert.deepEqual(npmBom.components, []);
        } else {
            assert.equal(record.bundleEvidence.mapSha256, fixture.mapSha256);
            assert(record.bundleEvidence.attributedBytes > 0);
            assert.equal(npmBom.components.length, 1);
            assert.equal(npmBom.components[0].name, path);
            assert.deepEqual(npmBom.components[0].evidence.occurrences, [{ location: 'highcharts.js' }]);
            assert.deepEqual(npmBom.dependencies, [{ ref: 'product', dependsOn: [npmBom.components[0]['bom-ref']] }]);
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
        entry: 'highcharts.js', title: 'Highcharts JS', version, modules: [shared], zipFiles: { ['code/' + shared]: shared }
    });
    const stockFixture = await chartFixture(root, {
        entry: 'highstock.js', title: 'Highcharts Stock', version, modules: [shared, stock]
    });
    const mapsFixture = await chartFixture(root, {
        entry: 'highmaps.js', title: 'Highcharts Maps', version, modules: [shared, maps], map: 'changed'
    });
    mockPublishedZips(t, root, new Map([
        [`/zips/Highcharts-${version}.zip`, coreFixture.archive],
        [`/zips/Highcharts-Stock-${version}.zip`, stockFixture.archive],
        [`/zips/Highcharts-Maps-${version}.zip`, mapsFixture.archive]
    ]));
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

test('Core archive replay merges static ESM edges with sibling bundle evidence in the shared npm report', async t => {
    const root = await mkdtemp(join(tmpdir(), 'published-all-charts-sbom-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const output = join(root, 'reports');
    await mkdir(output);
    await mkdir(join(root, 'code'));
    const version = '13.1.1';
    const shared = 'es-modules/Core/Shared.js';
    const leaf = 'es-modules/Core/Leaf.js';
    const source = 'export { leaf } from "./Leaf.js";';
    const leafSource = 'export const leaf = 1;';
    const modules = [shared];
    const extraEntry = 'highcharts-more.js';
    const extraBundle = await chartFixture(root, { entry: extraEntry, title: 'Highcharts JS', version, modules });
    const zipFiles = { ['code/' + shared]: source, ['code/' + leaf]: leafSource };
    for (const path of [extraEntry, 'highcharts-more.src.js', extraEntry + '.map']) {
        zipFiles['code/' + path] = await readFile(join(root, 'code', path));
    }

    const chartEntries = [
        ['core', 'highcharts.js', 'Highcharts JS', 'Highcharts'],
        ['stock', 'highstock.js', 'Highcharts Stock', 'Highcharts-Stock'],
        ['maps', 'highmaps.js', 'Highcharts Maps', 'Highcharts-Maps'],
        ['gantt', 'highcharts-gantt.js', 'Highcharts Gantt JS', 'Highcharts-Gantt']
    ];
    const archives = new Map();
    const npmFiles = [...extraBundle.files, [shared, sha256(source)], [leaf, sha256(leafSource)]];
    for (const [product, entry, title, zipName] of chartEntries) {
        const fixture = await chartFixture(root, { entry, title, version, modules, ...(product === 'core' && { zipFiles }) });
        archives.set(`/zips/${zipName}-${version}.zip`, fixture.archive);
        npmFiles.push(...fixture.files);
    }
    mockPublishedZips(t, root, archives);
    const keys = chartEntries.map(([product]) => product);
    const records = Object.fromEntries(keys.map(key => [key, { artifacts: [] }]));
    const release = chartRelease(version, npmFiles);
    const observer = observeCoreEsm();
    observer.visit(shared, Buffer.from(source), sha256(source));
    observer.visit(leaf, Buffer.from(leafSource), sha256(leafSource));
    release.npm.esmMembers = observer.members;
    await analyzeRelease(keys, release, root, output, records);

    const [npmArtifact, coreZip] = records.core.artifacts;
    for (const record of Object.values(records)) {
        assert(!Object.hasOwn(record, 'error'));
        assert.equal(record.artifacts[0], npmArtifact);
        assert(record.bundleEvidence.attributedBytes > 0);
    }
    const { archiveBundleEvidence } = records.core;
    assert.equal(archiveBundleEvidence.candidates, 2);
    assert.equal(archiveBundleEvidence.mappedNpmEntries, 2);
    assert.equal(archiveBundleEvidence.mappedZipEntries, 2);
    assert.equal(archiveBundleEvidence.entries.filter(({ entry }) => entry === 'highcharts.js').length, 1);
    const expected = [extraEntry, shared, ...chartEntries.map(([, entry]) => entry)].sort();
    const npmBom = await readBom(output, npmArtifact);
    const zipBom = await readBom(output, coreZip);
    for (const [bom, locations] of [[npmBom, expected], [zipBom, ['code/' + shared, 'code/highcharts-more.js', 'code/highcharts.js']]]) {
        assert.equal(bom.components.length, 2);
        const component = bom.components.find(item => item.name === shared);
        const leafComponent = bom.components.find(item => item.name === leaf);
        assert.deepEqual(component.evidence.occurrences.map(({ location }) => location).sort(), locations);
        const graph = new Map(bom.dependencies.map(({ ref, dependsOn }) => [ref, dependsOn]));
        assert.deepEqual(new Set(graph.get('product')), new Set([component['bom-ref'], leafComponent['bom-ref']]));
        assert.deepEqual(graph.get(component['bom-ref']), [leafComponent['bom-ref']]);
        assert.deepEqual(graph.get(leafComponent['bom-ref']), []);
    }
    assert.equal(npmArtifact.fileSummary.filesWithComponentOccurrences, 7);
    assert.equal(coreZip.fileSummary.filesWithComponentOccurrences, 4);
    assert.equal(npmArtifact.esmDependencyEvidence.totals.runtimeReferences, 1);
    assert.equal(coreZip.esmDependencyEvidence.totals.runtimeReferences, 1);
});
