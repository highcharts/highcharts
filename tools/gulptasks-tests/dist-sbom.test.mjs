import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { distSbom } = require('../gulptasks/dist-sbom.js');
const pdfBundles = require('../gulptasks/lib/pdf-bundle-components.json');

async function createDist(t) {
    const root = await mkdtemp(join(tmpdir(), 'highcharts-dist-sbom-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    return root;
}

async function writeProductFile(root, path, contents) {
    const file = join(root, 'highcharts', path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, contents);
}

test('inventories staged files and attributes vendor files by their bytes', async t => {
    const root = await createDist(t);
    const output = join(root, 'highcharts.cdx.json');
    const version = '13.1.1-candidate';
    const binary = Buffer.from([0x00, 0x80, 0xff]);
    const vendorPath = 'code/lib/jspdf.js';
    const jsPdf = new URL('../../node_modules/jspdf/', import.meta.url);
    const vendorBytes = await readFile(new URL('dist/jspdf.umd.min.js', jsPdf));
    const vendorManifest = JSON.parse(await readFile(new URL('package.json', jsPdf), 'utf8'));

    await writeProductFile(root, 'code/highcharts.js', `/**\n * @license Highcharts JS v${version} (2026-12-08)\n */\n`);
    await writeProductFile(root, 'graphics/icon.png', binary);
    await writeProductFile(root, 'js-gzip/highcharts.js', 'excluded');
    await writeProductFile(root, vendorPath, vendorBytes);

    await distSbom('highcharts', root);

    const raw = await readFile(output, 'utf8');
    const bom = JSON.parse(raw);
    assert.equal(bom.bomFormat, 'CycloneDX');
    assert.equal(bom.metadata.component.version, version);
    assert.ok(bom.compositions.some(({ aggregate }) => aggregate === 'incomplete'));

    const files = bom.components.filter(({ type }) => type === 'file');
    assert.deepEqual(files.map(({ name }) => name).sort(), [
        'code/highcharts.js', vendorPath, 'graphics/icon.png'
    ]);
    const image = files.find(({ name }) => name === 'graphics/icon.png');
    assert.deepEqual(image.hashes, [{
        alg: 'SHA-256', content: createHash('sha256').update(binary).digest('hex')
    }]);
    const purl = `pkg:npm/jspdf@${vendorManifest.version}`;
    const library = bom.components.find(component => component.purl === purl);
    assert.equal(library?.type, 'library');
    assert.ok(library.evidence.occurrences.some(({ location }) => location === vendorPath));

    await distSbom('highcharts', root);
    assert.equal(await readFile(output, 'utf8'), raw);

    const changedVendor = Buffer.from('different vendor contents');
    await writeProductFile(root, vendorPath, changedVendor);
    await distSbom('highcharts', root);

    const updated = JSON.parse(await readFile(output, 'utf8'));
    assert.ok(!updated.components.some(component => component.purl === purl));
    const vendorFile = updated.components.find(({ type, name }) => type === 'file' && name === vendorPath);
    assert.deepEqual(vendorFile?.hashes, [{
        alg: 'SHA-256', content: createHash('sha256').update(changedVendor).digest('hex')
    }]);
    assert.deepEqual(await readFile(join(root, 'highcharts', vendorPath)), changedVendor);
});

test('attributes embedded libraries to verified PDF bundle variants', async t => {
    const root = await createDist(t);
    const output = join(root, 'highcharts.cdx.json');
    const jsPdfPaths = ['code/lib/jspdf.js', 'code/lib/jspdf.src.js'];
    const svg2PdfPaths = ['code/lib/svg2pdf.js', 'code/lib/svg2pdf.src.js'];
    const embedded = {
        jspdf: ['@babel/helpers', 'fast-png', 'fflate', 'iobuffer', 'pako'],
        'svg2pdf.js': ['cssesc', 'font-family-papandreou', 'specificity', 'svgpath', 'tslib']
    };

    await writeProductFile(root, 'code/highcharts.js', '/**\n * @license Highcharts JS v13.1.1\n */\n');
    for (const [pkg, bundle, paths] of [
        ['jspdf', 'jspdf', jsPdfPaths],
        ['svg2pdf.js', 'svg2pdf', svg2PdfPaths]
    ]) {
        for (const [index, suffix] of ['.min.js', '.js'].entries()) {
            const source = new URL(`../../node_modules/${pkg}/dist/${bundle}.umd${suffix}`, import.meta.url);
            await writeProductFile(root, paths[index], await readFile(source));
        }
    }

    async function generateBom() {
        await distSbom('highcharts', root);
        return JSON.parse(await readFile(output, 'utf8'));
    }

    const bom = await generateBom();
    const components = bom.components.filter(({ 'bom-ref': ref }) => ref);
    const byRef = new Map(components.map(component => [component['bom-ref'], component]));
    const byName = new Map(components.map(component => [component.name, component]));
    const sourceCopies = {
        jspdf: ['bidiEngine.js adaptation', 'Unicode bidi class data'],
        'svg2pdf.js': ['rgbcolor.ts adaptation']
    };
    const verifiedBundles = [['jspdf', jsPdfPaths], ['svg2pdf.js', svg2PdfPaths]];
    function componentRef(name) {
        return byName.get(name)['bom-ref'];
    }
    function refs(names) {
        return names.map(componentRef).sort();
    }
    assert.equal(bom.specVersion, '1.6');
    assert.equal(byRef.size, components.length);
    assert.deepEqual(components.filter(({ purl }) => purl).map(({ name }) => name).sort(), [
        'jspdf', 'svg2pdf.js', ...embedded.jspdf, ...embedded['svg2pdf.js']
    ].sort());
    for (const [pkg, locations] of verifiedBundles) {
        for (const name of [pkg, ...embedded[pkg]]) {
            const component = byName.get(name);
            assert.equal(component.type, 'library');
            assert.equal(component['bom-ref'], component.purl);
        }
        for (const name of [pkg, ...embedded[pkg], ...sourceCopies[pkg]]) {
            const component = byName.get(name);
            assert.deepEqual(component.evidence.occurrences.map(({ location }) => location).sort(), locations);
        }
    }
    assert.equal(byName.get('@babel/helpers').purl, 'pkg:npm/%40babel/helpers@7.28.3');
    assert.equal(byName.get('fflate').purl, 'pkg:npm/fflate@0.8.1');
    assert.equal(byName.get('tslib').purl, 'pkg:npm/tslib@2.4.0');

    const dependencies = new Map(bom.dependencies.map(edge => [edge.ref, edge.dependsOn]));
    const productRef = bom.metadata.component['bom-ref'];
    function npmChildren(name) {
        return dependencies.get(componentRef(name)).filter(child => byRef.get(child)?.purl).sort();
    }
    assert.equal(bom.dependencies.length, dependencies.size);
    assert.ok(
        bom.dependencies.every(edge => [edge.ref, ...edge.dependsOn].every(id => id === productRef || byRef.has(id)))
    );
    assert.deepEqual([...dependencies.get(productRef)].sort(), refs(['jspdf', 'svg2pdf.js']));
    assert.deepEqual(npmChildren('jspdf'), refs(['@babel/helpers', 'fast-png', 'fflate']));
    assert.deepEqual(npmChildren('fast-png'), refs(['iobuffer', 'pako']));
    assert.deepEqual(npmChildren('svg2pdf.js'), refs([...embedded['svg2pdf.js'], 'jspdf']));

    const bidiEngine = byName.get('bidiEngine.js adaptation');
    const bidiData = byName.get('Unicode bidi class data');
    assert.ok(!Object.hasOwn(bidiEngine, 'version'));
    assert.equal(bidiEngine.externalReferences.find(({ type }) => type === 'evidence')?.url, bidiEngine['bom-ref']);
    assert.equal(bidiData.type, 'data');
    assert.equal(bidiData.version, '8.0.0');
    assert.ok(dependencies.get(componentRef('jspdf')).includes(bidiEngine['bom-ref']));
    assert.deepEqual(dependencies.get(bidiEngine['bom-ref']), [bidiData['bom-ref']]);

    const fontMetrics = byName.get('Adobe PDF Core 14 font metrics');
    assert.equal(fontMetrics.licenses[0].license.name, 'Adobe PDF Core 14 AFM notice');
    assert.match(fontMetrics.licenses[0].license.url, /standard_fonts_metrics\.js#L29-L42$/u);

    const imageWriter = byName.get('pdf.js image writer adaptation (stepanini15)');
    assert.deepEqual(imageWriter.licenses.map(({ license }) => license.id || license.name), ['MIT', 'FPDF']);
    assert.ok(imageWriter.licenses.every(({ license }) => license.url));

    const md5 = byName.get('md5.js adaptation');
    assert.ok(!Object.hasOwn(md5, 'licenses'));
    assert.ok(md5.externalReferences.some(({ comment }) => comment?.includes('original MD5 implementation')));
    assert.ok(md5.externalReferences.some(({ type, url }) => type === 'license' && url.endsWith('/LICENSE')));
    assert.match(md5.description, /Owen Leong.*MIT/u);

    const decoder = byName.get('WebPDecoder.js');
    assert.equal(
        decoder.externalReferences.find(({ type }) => type === 'license')?.url,
        'https://www.webmproject.org/license/additional/'
    );

    await writeProductFile(root, jsPdfPaths[0], 'changed jsPDF bundle');
    await rm(join(root, 'highcharts', svg2PdfPaths[0]));

    const partial = await generateBom();
    for (const [pkg, locations] of verifiedBundles) {
        for (const name of [pkg, ...embedded[pkg], ...sourceCopies[pkg]]) {
            const component = partial.components.find(candidate => candidate.name === name);
            assert.deepEqual(component?.evidence.occurrences.map(({ location }) => location), [locations[1]]);
        }
    }
    assert.deepEqual(partial.dependencies, bom.dependencies);

    await rm(join(root, 'highcharts', jsPdfPaths[1]));

    const svgOnly = await generateBom();
    const remainingRefs = refs(['svg2pdf.js', ...embedded['svg2pdf.js']]);
    const remainingComponents = svgOnly.components.filter(component => component['bom-ref']);
    const validRefs = new Set([productRef, ...remainingComponents.map(component => component['bom-ref'])]);
    assert.deepEqual(
        remainingComponents.filter(({ purl }) => purl).map(component => component['bom-ref']).sort(),
        remainingRefs
    );
    for (const component of remainingComponents) {
        assert.deepEqual(component.evidence.occurrences.map(({ location }) => location), [svg2PdfPaths[1]]);
    }
    assert.deepEqual(svgOnly.dependencies.find(({ ref }) => ref === productRef)?.dependsOn, refs(['svg2pdf.js']));
    for (const { ref, dependsOn } of svgOnly.dependencies) {
        assert.ok(validRefs.has(ref), ref);
        for (const dependency of dependsOn ?? []) {
            assert.ok(validRefs.has(dependency), dependency);
        }
    }
});

test('retains the PDF package when its bundle no longer matches the audited digest', async t => {
    const root = await createDist(t);
    const output = join(root, 'highcharts.cdx.json');
    const vendorPath = 'code/lib/jspdf.src.js';
    const jsPdf = new URL('../../node_modules/jspdf/', import.meta.url);
    const { version } = JSON.parse(await readFile(new URL('package.json', jsPdf), 'utf8'));
    const packageRef = `pkg:npm/jspdf@${version}`;
    t.mock.property(pdfBundles.jspdf.files, 'jspdf.src.js', '0'.repeat(64));

    await writeProductFile(root, 'code/highcharts.js', '/**\n * @license Highcharts JS v13.1.1\n */\n');
    await writeProductFile(root, vendorPath, await readFile(new URL('dist/jspdf.umd.js', jsPdf)));
    await distSbom('highcharts', root);

    const bom = JSON.parse(await readFile(output, 'utf8'));
    const components = bom.components.filter(component => component['bom-ref']);
    const productRef = bom.metadata.component['bom-ref'];
    assert.deepEqual(components.map(({ purl }) => purl), [packageRef]);
    assert.deepEqual(components[0].evidence.occurrences, [{ location: vendorPath }]);
    assert.deepEqual(bom.dependencies.find(({ ref }) => ref === productRef)?.dependsOn, [packageRef]);
    assert.deepEqual(bom.dependencies.find(({ ref }) => ref === packageRef)?.dependsOn ?? [], []);

    const minPath = 'code/lib/jspdf.js';
    await writeProductFile(root, minPath, await readFile(new URL('dist/jspdf.umd.min.js', jsPdf)));
    await distSbom('highcharts', root);

    const mixed = JSON.parse(await readFile(output, 'utf8'));
    const supplier = mixed.components.find(({ purl }) => purl === packageRef);
    assert.deepEqual(supplier.evidence.occurrences, [{ location: vendorPath }, { location: minPath }]);
    assert.deepEqual(supplier.externalReferences, [{ type: 'evidence', url: pdfBundles.jspdf.source }]);
    const embedded = mixed.components.find(({ name }) => name === 'fast-png');
    assert.deepEqual(embedded.evidence.occurrences, [{ location: minPath }]);
});

test('links an installed svg2pdf bundle to the shipped compatible jsPDF peer', async t => {
    const root = await createDist(t);
    const svg2Pdf = new URL('../../node_modules/svg2pdf.js/', import.meta.url);
    const jsPdf = new URL('../../node_modules/jspdf/', import.meta.url);
    const svgManifest = JSON.parse(await readFile(new URL('package.json', svg2Pdf), 'utf8'));
    const jsPdfManifest = JSON.parse(await readFile(new URL('package.json', jsPdf), 'utf8'));
    const svgRef = `pkg:npm/svg2pdf.js@${svgManifest.version}`;
    const jsPdfRef = `pkg:npm/jspdf@${jsPdfManifest.version}`;
    const svgPath = 'code/lib/svg2pdf.js';
    t.mock.property(pdfBundles['svg2pdf.js'].files, 'svg2pdf.js', '0'.repeat(64));

    await writeProductFile(root, 'code/highcharts.js', '/**\n * @license Highcharts JS v13.1.1\n */\n');
    await writeProductFile(root, svgPath, await readFile(new URL('dist/svg2pdf.umd.min.js', svg2Pdf)));
    await writeProductFile(root, 'code/lib/jspdf.js', await readFile(new URL('dist/jspdf.umd.min.js', jsPdf)));
    await distSbom('highcharts', root);

    const bom = JSON.parse(await readFile(join(root, 'highcharts.cdx.json'), 'utf8'));
    const svg = bom.components.find(({ purl }) => purl === svgRef);
    assert.deepEqual(svg?.evidence.occurrences, [{ location: svgPath }]);
    assert.deepEqual(bom.dependencies.find(({ ref }) => ref === svgRef)?.dependsOn, [jsPdfRef]);
});

test('rejects unknown products and missing product entries', async t => {
    const root = await createDist(t);
    await writeProductFile(root, 'SECURITY.md', 'missing the built entry');

    await assert.rejects(distSbom('unknown', root));
    await assert.rejects(distSbom('highcharts', root));
    await assert.rejects(readFile(join(root, 'highcharts.cdx.json')), { code: 'ENOENT' });
});

test('attributes an audited staged PDF bundle that differs from the installed package', async t => {
    const root = await createDist(t);
    const vendorPath = 'code/lib/jspdf.js';
    const archivedBundle = 'archived jsPDF UMD bytes';
    const archivedVersion = '1.5.3';
    t.mock.property(pdfBundles.jspdf, 'version', archivedVersion);
    t.mock.property(pdfBundles.jspdf.files, 'jspdf.js', createHash('sha256').update(archivedBundle).digest('hex'));

    await writeProductFile(root, 'code/highcharts.js', '/**\n * @license Highcharts JS v13.1.1\n */\n');
    await writeProductFile(root, vendorPath, archivedBundle);
    await writeProductFile(root, 'code/lib/svg2pdf.js', await readFile(
        new URL('../../node_modules/svg2pdf.js/dist/svg2pdf.umd.min.js', import.meta.url)
    ));
    await distSbom('highcharts', root);

    const bom = JSON.parse(await readFile(join(root, 'highcharts.cdx.json'), 'utf8'));
    const supplier = bom.components.find(({ purl }) => purl === `pkg:npm/jspdf@${archivedVersion}`);
    assert.deepEqual(supplier?.evidence.occurrences, [{ location: vendorPath }]);
    const embedded = bom.components.find(({ name }) => name === 'fast-png');
    assert.deepEqual(embedded?.evidence.occurrences, [{ location: vendorPath }]);
    const svg = bom.components.find(({ name }) => name === 'svg2pdf.js');
    const svgPeers = bom.dependencies.find(({ ref }) => ref === svg['bom-ref']);
    assert.ok(!svgPeers.dependsOn.includes(supplier['bom-ref']));
});
