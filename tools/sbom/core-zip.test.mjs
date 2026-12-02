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
const omggifName = 'omggif';
const omggifRef = 'highcharts:copied-source:jspdf:omggif';
const webpDecoderName = 'WebPDecoder.js';
const webpDecoderRef = 'highcharts:copied-source:jspdf:WebPDecoder.js';
const newCopiedSources = ['JPEGEncoder.js', 'rgbcolor.js', 'md5.js', 'rc4.js', 'bidiEngine.js'];
const newCopiedRefs = newCopiedSources.map(name => 'highcharts:copied-source:jspdf:' + name);
const babelHelpersRef = 'pkg:npm/%40babel/helpers@7.28.3';
const coreCopiedRefs = [webpDecoderRef, ...newCopiedRefs, babelHelpersRef];
const releaseVersion = '13.1.1';
const products = ['core', 'stock', 'maps', 'gantt'];
const jsPdfLocations = ['code/lib/jspdf.js', 'code/lib/jspdf.src.js'];

function assertNoComponent(result, ref) {
    assert(!result.components.some(component => component['bom-ref'] === ref));
    assert(!result.dependencies.some(node => node.ref === ref || node.dependsOn.includes(ref)));
}

function withoutComponents({ components, dependencies }, omittedRefs) {
    return {
        components: components.filter(component => !omittedRefs.includes(component['bom-ref'])),
        dependencies: dependencies.filter(node => !omittedRefs.includes(node.ref)).map(({ ref, dependsOn }) =>
            ({ ref, dependsOn: dependsOn.filter(dependency => !omittedRefs.includes(dependency)) }))
    };
}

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
    assert.equal(verified.components.length, 20);
    const { revision, files: variants, sources } = vendor.copiedJsPdf;
    const jsPdf = verified.dependencies.find(node => node.ref === 'pkg:npm/jspdf@4.2.1');
    for (const [ref, expectedName, sourceEvidence] of [
        [fileSaverRef, fileSaverName, sources.fileSaver], [omggifRef, omggifName, sources.omggif],
        [webpDecoderRef, webpDecoderName, sources.webpDecoder],
        ...newCopiedSources.map((name, index) =>
            [newCopiedRefs[index], name, Object.values(sources).find(source => source.name === name)])
    ]) {
        const component = verified.components.find(candidate => candidate['bom-ref'] === ref);
        assert.equal(component.name, expectedName);
        assert.equal(component.type, 'library');
        assert(!Object.hasOwn(component, 'version'));
        assert(!Object.hasOwn(component, 'purl'));
        if (ref === webpDecoderRef) {
            assert.deepEqual(component.licenses, [
                { license: { id: 'BSD-3-Clause', url: 'https://www.webmproject.org/license/software/' } },
                { license: { id: 'MIT', url: `https://github.com/parallax/jsPDF/blob/${revision}/src/libs/WebPDecoder.js#L5254-L5265` } }
            ]);
            assert.deepEqual(component.externalReferences.filter(({ type }) => type === 'license').map(({ url }) => url), [
                'https://www.webmproject.org/license/software/',
                `https://github.com/parallax/jsPDF/blob/${revision}/src/libs/WebPDecoder.js#L5254-L5265`,
                'https://www.webmproject.org/license/additional/'
            ]);
        } else if (!newCopiedRefs.includes(ref)) {
            assert.deepEqual(component.licenses, [{ license: { id: 'MIT' } }]);
        }
        const source = component.externalReferences.find(reference => reference.type === 'vcs');
        assert(source.url.endsWith(`/${revision}/${sourceEvidence.sourcePath.slice(3)}`));
        assert.deepEqual(source.hashes, [{ alg: 'SHA-256', content: sourceEvidence.sourceSha256 }]);
        assert.deepEqual(locations(verified, expectedName), jsPdfLocations);
        const properties = new Map(component.properties.map(({ name, value }) => [name, value]));
        assert.equal(properties.get('highcharts:copied-source:revision'), revision);
        for (const [location, { mapSha256 }] of Object.entries(variants)) {
            assert.equal(properties.get(`highcharts:copied-source:map-sha256:${location}`), mapSha256);
            assert(Number(properties.get(`highcharts:copied-source:mapped-spans:${location}`)) > 0);
        }
        if (ref === webpDecoderRef) {
            assert.equal(properties.get('highcharts:copied-source:mapped-spans:code/lib/jspdf.src.js'), '113137');
            assert.equal(properties.get('highcharts:copied-source:mapped-spans:code/lib/jspdf.js'), '55790');
        }
        if (expectedName === 'JPEGEncoder.js') {
            assert.deepEqual(component.licenses, [{ license: { id: 'BSD-3-Clause' } }]);
            assert.equal(properties.get('highcharts:copied-source:mapped-spans:code/lib/jspdf.src.js'), '17897');
            assert.equal(properties.get('highcharts:copied-source:mapped-spans:code/lib/jspdf.js'), '6034');
        }
        if (expectedName === 'bidiEngine.js') {
            assert.deepEqual(component.licenses, [{ license: { id: 'MIT' } }]);
        }
        if (expectedName === 'rc4.js') {
            assert.deepEqual(component.licenses, [
                { license: { name: 'FPDF', url: 'https://www.fpdf.org/en/script/script37.php' } }
            ]);
        }
        if (['md5.js', 'rgbcolor.js'].includes(expectedName)) {
            assert(!Object.hasOwn(component, 'licenses'));
            assert.equal(properties.get('highcharts:copied-source:license-status'), 'unresolved');
            assert.match(properties.get('highcharts:copied-source:license-notice'),
                expectedName === 'md5.js' ? /Joseph Myers specifies no particular license/u : /Use it if you like it/u);
        }
        assert.equal(jsPdf.dependsOn.filter(dependency => dependency === ref).length, 1);
    }
    assert.equal(verified.components.find(c => c.name === 'fflate').version, '0.8.1');
    const babelHelpers = verified.components.find(c => c['bom-ref'] === babelHelpersRef);
    assert.equal(babelHelpers.name, '@babel/helpers');
    assert.equal(babelHelpers.version, '7.28.3');
    assert.equal(babelHelpers.purl, babelHelpersRef);
    assert.equal(jsPdf.dependsOn.filter(ref => ref === babelHelpersRef).length, 1);
    assert.deepEqual(locations(verified, '@babel/helpers'), jsPdfLocations);
    assert.equal(babelHelpers.properties.find(({ name }) =>
        name === 'highcharts:generated-helpers:mapped-spans').value, '230');
    assert.deepEqual(locations(verified, 'fflate'), jsPdfLocations);
    assert.deepEqual(locations(verified, 'tslib'), ['code/lib/svg2pdf.js', 'code/lib/svg2pdf.src.js']);
    const leaves = verified.dependencies.filter(({ dependsOn }) => dependsOn.length === 0);
    assert.deepEqual(leaves.map(({ ref }) => ref).sort(), [
        fileSaverRef,
        webpDecoderRef,
        omggifRef,
        ...newCopiedRefs,
        babelHelpersRef,
        'pkg:npm/cssesc@3.0.0',
        'pkg:npm/fflate@0.8.1',
        'pkg:npm/font-family-papandreou@0.2.0-patch1',
        'pkg:npm/iobuffer@5.4.0',
        'pkg:npm/pako@2.1.0',
        'pkg:npm/specificity@0.4.1',
        'pkg:npm/svgpath@2.5.0',
        'pkg:npm/tslib@2.4.0'
    ].sort());

    const output = join(root, 'reports');
    const downloads = join(root, 'downloads');
    await Promise.all([mkdir(output), mkdir(downloads)]);
    const archives = new Map();
    const files = [];
    const existingEvidence = withoutComponents(verified, coreCopiedRefs);
    for (const product of products) {
        const definition = productDefinitions[product];
        const result = product === 'core' ? verified : await inventory(releaseVersion, product);
        const zipName = product === 'core' ? 'Highcharts' : definition.name.replaceAll(' ', '-');
        const bytes = product === 'core' ? archive : await readFile(join(root, 'core.zip'));
        archives.set(`/zips/${zipName}-${releaseVersion}.zip`, bytes);
        files.push([definition.entry, result.entrySha256]);
        const expected = product === 'core' ? verified : existingEvidence;
        assert.deepEqual(result.components, expected.components);
        assert.deepEqual(result.dependencies, expected.dependencies);

        for (const version of ['13.1.0', `${releaseVersion}-modified`]) {
            const otherVersion = await inventory(version, product);
            assert.equal(otherVersion.version, version);
            assertNoComponent(otherVersion, fileSaverRef);
            assertNoComponent(otherVersion, omggifRef);
            for (const ref of coreCopiedRefs) {
                assertNoComponent(otherVersion, ref);
            }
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
    assertNoComponent(npmBom, fileSaverRef);
    assertNoComponent(npmBom, omggifRef);
    for (const ref of coreCopiedRefs) {
        assertNoComponent(npmBom, ref);
    }
    for (const [product, record] of Object.entries(records)) {
        assert(!Object.hasOwn(record, 'error'));
        assert.deepEqual(record.artifacts.map(artifact => artifact.channel), ['npm', 'zip']);
        assert.equal(record.artifacts[0], npmArtifact);
        const zipBom = JSON.parse(await readFile(join(output, record.artifacts[1].sbom), 'utf8'));
        assert.deepEqual(locations(zipBom, fileSaverName), jsPdfLocations);
        assert.deepEqual(locations(zipBom, omggifName), jsPdfLocations);
        if (product === 'core') {
            for (const name of [webpDecoderName, ...newCopiedSources]) {
                assert.deepEqual(locations(zipBom, name), jsPdfLocations);
            }
            assert.deepEqual(locations(zipBom, '@babel/helpers'), jsPdfLocations);
            assert.deepEqual(zipBom.dependencies, verified.dependencies);
        } else {
            for (const ref of coreCopiedRefs) {
                assertNoComponent(zipBom, ref);
            }
            assert.deepEqual(zipBom.dependencies, existingEvidence.dependencies);
        }
    }

    const jsPdfMembers = ['jspdf.js', 'jspdf.src.js'];
    for (const [changed, retained] of [jsPdfMembers, [...jsPdfMembers].reverse()]) {
        const changedPath = join(vendorDir, changed);
        const original = await readFile(changedPath);
        await writeFile(changedPath, 'changed vendor bytes');
        for (const product of products) {
            const partial = await inventory(releaseVersion, product);
            assert.deepEqual(locations(partial, fileSaverName), ['code/lib/' + retained]);
            assert.deepEqual(locations(partial, omggifName), ['code/lib/' + retained]);
            if (product === 'core') {
                for (const name of [webpDecoderName, ...newCopiedSources]) {
                    assert.deepEqual(locations(partial, name), ['code/lib/' + retained]);
                }
                assert.deepEqual(locations(partial, '@babel/helpers'), ['code/lib/' + retained]);
            }
            assert.deepEqual(locations(partial, 'fflate'), ['code/lib/' + retained]);
            assert.deepEqual(locations(partial, 'tslib'), locations(verified, 'tslib'));
            assert(partial.notes.some(note => note.includes(`code/lib/${changed} SHA-256 differs`) &&
                /Expected [a-f0-9]{64}, observed [a-f0-9]{64}/u.test(note)));
        }
        await writeFile(changedPath, original);

        const location = 'code/lib/' + changed;
        const { supplierFile } = variants[location];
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
                assert.deepEqual(locations(partial, omggifName), ['code/lib/' + retained]);
                if (product === 'core') {
                    for (const name of [webpDecoderName, ...newCopiedSources]) {
                        assert.deepEqual(locations(partial, name), ['code/lib/' + retained]);
                        assert(partial.notes.some(note => note.includes(`${name} attribution unavailable for ${location}`) &&
                            note.includes('Supplier map SHA-256 differs')));
                    }
                    assert.deepEqual(locations(partial, '@babel/helpers'), jsPdfLocations);
                }
                assert(partial.notes.some(note => note.includes(`${omggifName} attribution unavailable for ${location}`) &&
                    note.includes('Supplier map SHA-256 differs')));
                assert.deepEqual(locations(partial, 'fflate'), locations(verified, 'fflate'));
                assert(partial.notes.some(note => note.includes(`FileSaver.js attribution unavailable for ${location}`) &&
                    note.includes('Supplier map SHA-256 differs')));
            }
        } finally {
            mockedReadFile.mock.restore();
            syncBuiltinESMExports();
        }
    }

    for (const [source, omittedRef, scopedProducts] of [
        [sources.omggif, omggifRef, products], [sources.webpDecoder, webpDecoderRef, ['core']],
        [sources.jpegEncoder, newCopiedRefs[0], ['core']]
    ]) {
        const { sourceSha256 } = source;
        source.sourceSha256 = '0'.repeat(64);
        try {
            for (const product of scopedProducts) {
                const partial = await inventory(releaseVersion, product);
                const expected = withoutComponents(product === 'core' ? verified : existingEvidence, [omittedRef]);
                assert.deepEqual(partial.components, expected.components);
                assert.deepEqual(partial.dependencies, expected.dependencies);
                for (const location of jsPdfLocations) {
                    assert(partial.notes.some(note =>
                        note.includes(`${source.name} attribution unavailable for ${location}`) &&
                        note.includes('Supplier map source does not match')));
                }
            }
        } finally {
            source.sourceSha256 = sourceSha256;
        }
    }

    const generated = vendor.generatedJsPdfHelpers.files;
    const originalGenerated = generated['code/lib/jspdf.js'];
    generated['code/lib/jspdf.js'] = '0'.repeat(64);
    try {
        const partial = await inventory();
        assert.deepEqual(locations(partial, '@babel/helpers'), ['code/lib/jspdf.src.js']);
        assert.deepEqual(withoutComponents(partial, [babelHelpersRef]), withoutComponents(verified, [babelHelpersRef]));
    } finally {
        generated['code/lib/jspdf.js'] = originalGenerated;
    }
});

test('binds FileSaver mappings to each supplier variant and rejects stale map substitutions', async () => {
    const dist = dirname(require.resolve('jspdf'));
    const { files, sources: { fileSaver: { sourcePath, sourceSha256 } } } = vendor.copiedJsPdf;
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
