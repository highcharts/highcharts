/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import gulp from 'gulp';
import zip from 'gulp-zip';
import { productDefinitions, readZip, verifyMappedSource } from './core-zip.mjs';
import { analyzeRelease } from './published.mjs';

const require = createRequire(import.meta.url);
const vendor = require('./core-zip-vendor.json');
const fileSaverName = 'FileSaver.js';
const fileSaverRef = 'highcharts:copied-source:jspdf:FileSaver.js';
const releaseVersion = '13.1.1';
const products = ['core', 'stock', 'maps', 'gantt'];

test('records embedded PDF occurrences only for members with matching bytes', async t => {
    const root = await mkdtemp(join(tmpdir(), 'sbom-zip-'));
    t.after(() => rm(root, { recursive: true, force: true }));

    const vendorDir = join(root, 'code', 'lib');
    await mkdir(vendorDir, { recursive: true });
    const entry = join(root, 'code', 'highcharts.js');
    async function inventory(version = releaseVersion, product = 'core') {
        const { entry: entryName, banners: [title] } = productDefinitions[product];
        await writeFile(join(root, 'code', entryName), `!/**\n * ${title} v${version} (2026-09-20)\n */`);
        await pipeline(
            gulp.src([`code/${entryName}`, 'code/lib/**'], { cwd: root, base: root }),
            zip('core.zip'),
            gulp.dest(root)
        );
        return readZip(join(root, 'core.zip'), product);
    }

    function locations(result, component) {
        return result.components.find(c => c.name === component)
            .evidence.occurrences.map(({ location }) => location).sort();
    }

    const unmatched = await inventory();
    assert.deepEqual(unmatched.components, []);
    assert.deepEqual(unmatched.dependencies, []);

    for (const [name, packageName] of [['jspdf', 'jspdf'], ['svg2pdf', 'svg2pdf.js']]) {
        const dist = dirname(require.resolve(packageName));
        await copyFile(join(dist, `${name}.umd.js`), join(vendorDir, `${name}.src.js`));
        await copyFile(join(dist, `${name}.umd.min.js`), join(vendorDir, `${name}.js`));
    }

    const verified = await inventory();
    const archive = await readFile(join(root, 'core.zip'));
    assert.equal(verified.sha256, createHash('sha256').update(archive).digest('hex'));
    assert.equal(verified.entrySha256, createHash('sha256').update(await readFile(entry)).digest('hex'));
    assert.equal(verified.version, releaseVersion);
    const fileSaver = verified.components.find(component => component['bom-ref'] === fileSaverRef);
    assert.equal(fileSaver.name, fileSaverName);
    assert.equal(fileSaver.type, 'library');
    assert(!Object.hasOwn(fileSaver, 'version'));
    assert(!Object.hasOwn(fileSaver, 'purl'));
    const { revision, sourceSha256 } = vendor.copiedFileSaver;
    const source = fileSaver.externalReferences.find(reference => reference.type === 'vcs');
    assert(source.url.includes(revision));
    assert.deepEqual(source.hashes, [{ alg: 'SHA-256', content: sourceSha256 }]);
    assert.equal(fileSaver.properties.find(property => property.name === 'highcharts:copied-source:revision')?.value,
        revision);
    assert.equal(verified.components.length, 12);
    assert.deepEqual(locations(verified, fileSaverName), ['code/lib/jspdf.js', 'code/lib/jspdf.src.js']);
    const properties = new Map(fileSaver.properties.map(({ name, value }) => [name, value]));
    for (const [location, { mapSha256 }] of Object.entries(vendor.copiedFileSaver.files)) {
        assert.equal(properties.get(`highcharts:copied-source:map-sha256:${location}`), mapSha256);
        assert(Number(properties.get(`highcharts:copied-source:mapped-spans:${location}`)) > 0);
    }
    const jsPdf = verified.dependencies.find(node => node.ref === 'pkg:npm/jspdf@4.2.1');
    assert.equal(jsPdf.dependsOn.filter(ref => ref === fileSaverRef).length, 1);
    assert.equal(verified.components.find(c => c.name === 'fflate').version, '0.8.1');
    assert.deepEqual(locations(verified, 'fflate'), ['code/lib/jspdf.js', 'code/lib/jspdf.src.js']);
    assert.deepEqual(locations(verified, 'tslib'), ['code/lib/svg2pdf.js', 'code/lib/svg2pdf.src.js']);
    const leaves = verified.dependencies.filter(({ dependsOn }) => dependsOn.length === 0);
    assert.deepEqual(leaves.map(({ ref }) => ref).sort(), [
        fileSaverRef,
        'pkg:npm/cssesc@3.0.0',
        'pkg:npm/fflate@0.8.1',
        'pkg:npm/font-family-papandreou@0.2.0-patch1',
        'pkg:npm/iobuffer@5.4.0',
        'pkg:npm/pako@2.1.0',
        'pkg:npm/specificity@0.4.1',
        'pkg:npm/svgpath@2.5.0',
        'pkg:npm/tslib@2.4.0'
    ]);

    const output = join(root, 'reports');
    const downloads = join(root, 'downloads');
    await Promise.all([mkdir(output), mkdir(downloads)]);
    const archives = new Map();
    const files = [];
    for (const product of products) {
        const definition = productDefinitions[product];
        const result = product === 'core' ? verified : await inventory(releaseVersion, product);
        const zipName = product === 'core' ? 'Highcharts' : definition.name.replaceAll(' ', '-');
        const bytes = product === 'core' ? archive : await readFile(join(root, 'core.zip'));
        archives.set(`/zips/${zipName}-${releaseVersion}.zip`, bytes);
        files.push([definition.entry, result.entrySha256]);
        assert.deepEqual(result.components, verified.components);
        assert.deepEqual(result.dependencies, verified.dependencies);

        for (const version of ['13.1.0', `${releaseVersion}-modified`]) {
            const otherVersion = await inventory(version, product);
            assert.equal(otherVersion.version, version);
            assert(!otherVersion.components.some(component => component['bom-ref'] === fileSaverRef));
            assert.deepEqual(locations(otherVersion, 'fflate'), locations(verified, 'fflate'));
        }
    }
    t.mock.method(globalThis, 'fetch', async url => new Response(archives.get(new URL(url).pathname)));
    const records = Object.fromEntries(products.map(product => [product, { artifacts: [] }]));
    const npm = {
        manifest: { name: 'highcharts', version: verified.version },
        version: verified.version,
        files,
        sha256: 'a'.repeat(64)
    };
    await analyzeRelease(products, { npm }, downloads, output, records);
    const [npmArtifact] = records.core.artifacts;
    const npmBom = JSON.parse(await readFile(join(output, npmArtifact.sbom), 'utf8'));
    assert(!npmBom.components.some(component => component['bom-ref'] === fileSaverRef));
    assert(!npmBom.dependencies.some(node => node.ref === fileSaverRef || node.dependsOn.includes(fileSaverRef)));
    for (const record of Object.values(records)) {
        assert(!Object.hasOwn(record, 'error'));
        assert.deepEqual(record.artifacts.map(artifact => artifact.channel), ['npm', 'zip']);
        assert.equal(record.artifacts[0], npmArtifact);
        const zipBom = JSON.parse(await readFile(join(output, record.artifacts[1].sbom), 'utf8'));
        assert.deepEqual(locations(zipBom, fileSaverName), locations(verified, fileSaverName));
    }

    const jsPdfMembers = ['jspdf.js', 'jspdf.src.js'];
    for (const [changed, retained] of [jsPdfMembers, [...jsPdfMembers].reverse()]) {
        const changedPath = join(vendorDir, changed);
        const original = await readFile(changedPath);
        await writeFile(changedPath, 'changed vendor bytes');
        for (const product of products) {
            const partial = await inventory(releaseVersion, product);
            assert.deepEqual(locations(partial, fileSaverName), ['code/lib/' + retained]);
            assert.deepEqual(locations(partial, 'fflate'), ['code/lib/' + retained]);
            assert.deepEqual(locations(partial, 'tslib'), locations(verified, 'tslib'));
            assert(partial.notes.some(note => note.includes(`code/lib/${changed} SHA-256 differs`) &&
                /Expected [a-f0-9]{64}, observed [a-f0-9]{64}/u.test(note)));
        }
        await writeFile(changedPath, original);

        const location = 'code/lib/' + changed;
        const { supplierFile } = vendor.copiedFileSaver.files[location];
        const mapPath = join(dirname(require.resolve('jspdf')), supplierFile + '.map');
        const mapUrl = pathToFileURL(mapPath).href;
        const stale = JSON.parse(await readFile(mapPath));
        stale.mappings = 'A';
        const staleBytes = Buffer.from(JSON.stringify(stale));
        const originalReadFile = readFile;
        const mockedReadFile = t.mock.method(require('node:fs/promises'), 'readFile', (path, ...args) => (
            String(path) === mapUrl || path === mapPath ? Promise.resolve(staleBytes) : originalReadFile(path, ...args)
        ));
        syncBuiltinESMExports();
        try {
            for (const product of products) {
                const partial = await inventory(releaseVersion, product);
                assert.deepEqual(locations(partial, fileSaverName), ['code/lib/' + retained]);
                assert.deepEqual(locations(partial, 'fflate'), locations(verified, 'fflate'));
                assert(partial.notes.some(note => note.includes(`FileSaver.js attribution unavailable for ${location}`) &&
                    note.includes('Supplier map SHA-256 differs')));
            }
        } finally {
            mockedReadFile.mock.restore();
            syncBuiltinESMExports();
        }
    }
});

test('binds FileSaver mappings to each supplier variant and rejects stale map substitutions', async () => {
    const dist = dirname(require.resolve('jspdf'));
    const { files, sourcePath, sourceSha256 } = vendor.copiedFileSaver;
    const evidence = Object.values(files).map(variant => ({ ...variant, sourcePath, sourceSha256 }));
    const maps = await Promise.all(evidence.map(({ supplierFile }) =>
        readFile(join(dist, supplierFile + '.map'))));
    for (const [index, map] of maps.entries()) {
        assert(verifyMappedSource(map, evidence[index]) > 0);
        assert.throws(() => verifyMappedSource(map, evidence[1 - index]), /SHA-256/u);

        const stale = JSON.parse(map);
        // Preserve the mapped FileSaver.js source while changing generated coordinates.
        stale.mappings = 'A';
        const staleBytes = Buffer.from(JSON.stringify(stale));
        assert.throws(() => verifyMappedSource(staleBytes, evidence[index]), /SHA-256/u);
        const mapSha256 = createHash('sha256').update(staleBytes).digest('hex');
        assert.throws(() => verifyMappedSource(staleBytes, { ...evidence[index], mapSha256 }), /no generated spans/u);
    }
});

test('recognizes historical Stock and Maps banners only for the matching product', async t => {
    const root = await mkdtemp(join(tmpdir(), 'sbom-zip-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await mkdir(join(root, 'code'));

    const fixtures = [
        ['stock', 'highstock.js', 'Highstock JS', '11.4.8'],
        ['maps', 'highmaps.js', 'Highmaps JS', '11.4.8'],
        ['stock', 'highstock.js', 'Highchart Stock', '12.4.0']
    ];
    for (const [product, entry, label, version] of fixtures) {
        const path = join(root, 'code', entry);
        const build = async banner => {
            await writeFile(path, `!/**\n * ${banner} v${version} (2025-09-04)\n */`);
            await pipeline(
                gulp.src(`code/${entry}`, { cwd: root, base: root }),
                zip(`${product}.zip`),
                gulp.dest(root)
            );
            return readZip(join(root, `${product}.zip`), product);
        };
        assert.equal((await build(label)).version, version);
        await assert.rejects(build(product === 'stock' ? 'Highmaps JS' : 'Highstock JS'), /Cannot determine/u);
    }
});
