/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import gulp from 'gulp';
import zip from 'gulp-zip';
import { productDefinitions, readZip, verifyMappedSource } from './core-zip.mjs';
import { verifyFflateBitReversal } from './core-zip-replay.mjs';
import { analyzeRelease } from './published.mjs';

const require = createRequire(import.meta.url);
const vendor = require('./core-zip-vendor.json');
const fileSaverName = 'FileSaver.js';
const fileSaverRef = 'highcharts:copied-source:jspdf:FileSaver.js';
const omggifName = 'omggif';
const omggifRef = 'highcharts:copied-source:jspdf:omggif';
const webpDecoderName = 'WebPDecoder.js';
const webpDecoderRef = 'highcharts:copied-source:jspdf:WebPDecoder.js';
const newCopiedSources = ['JPEGEncoder.js', 'rgbcolor.js', 'md5.js', 'rc4.js', 'bidiEngine.js', 'BMPDecoder.js'];
const newCopiedRefs = newCopiedSources.map(name => 'highcharts:copied-source:jspdf:' + name);
const babelHelpersRef = 'pkg:npm/%40babel/helpers@7.28.3';
const rgbNotice = {
    name: 'Stoyan Stefanov RGB color parser reuse notice',
    url: 'https://web.archive.org/web/20060317183706id_/http://www.phpied.com/rgb-color-parser-in-javascript/'
};
const md5Notice = {
    name: 'Joseph Myers original MD5 public-domain statement',
    url: 'https://web.archive.org/web/20210921225400id_/http://josephmyers.com/'
};
const svgRgbColorRef = 'highcharts:copied-source:svg2pdf.js:rgbcolor.ts';
const unicodeDataRef = 'highcharts:copied-source:jspdf:unicode-bidi-data';
const adobeMetricsRef = 'highcharts:copied-source:jspdf:adobe-core14-font-metrics';
const arabicDataRef = 'highcharts:copied-source:jspdf:unicode-arabic-presentation-data';
const arabicDataName = 'TCPDF-derived Arabic presentation forms data';
const dataRefs = [unicodeDataRef, adobeMetricsRef, arabicDataRef];
const jpegDimensionsRef = 'highcharts:copied-source:jspdf:64lines-jpeg-dimensions';
const jpegDimensionsName = '64lines JPEG dimensions adaptation';
const pdfkitRef = 'highcharts:copied-source:jspdf:pdfkit-truetype';
const pdfkitName = 'PDFKit TrueType font adaptations';
const pdfJsWriterRef = 'highcharts:copied-source:jspdf:pdf-js-image-writer';
const pdfJsWriterName = 'pdf.js image writer adaptation (stepanini15)';
const pathArcRef = 'highcharts:copied-source:jspdf:path-arc-utils';
const pathArcName = 'PathArcUtils circular arc adaptation';
const zlibRef = 'highcharts:copied-source:pako:zlib-port';
const zlibName = 'zlib JavaScript port';
const pakoRef = 'pkg:npm/pako@2.1.0';
const uzipRef = 'highcharts:copied-source:fflate:uzip-huffman';
const uzipName = 'UZIP.js Huffman tree adaptations';
const bitReversalRef = 'highcharts:copied-source:fflate:bit-reversal-snippet';
const bitReversalName = 'ZER0 Stack Overflow bit-reversal adaptation';
const esprimaRef = 'highcharts:copied-source:svgpath:esprima-numeric-scanner';
const esprimaName = 'Esprima numeric scanning adaptation';
const raphaelRef = 'highcharts:copied-source:svgpath:raphael-path-command-grouping';
const raphaelName = 'Raphaël repeated SVG command adaptation';
const scopedJsPdfSources = [
    ...newCopiedSources, 'Unicode bidi class data', 'Adobe PDF Core 14 font metrics',
    arabicDataName, jpegDimensionsName, pdfkitName, pdfJsWriterName, pathArcName,
    uzipName, bitReversalName
];
const coreCopiedRefs = [
    ...newCopiedRefs, babelHelpersRef, svgRgbColorRef, ...dataRefs,
    jpegDimensionsRef, pdfkitRef, pdfJsWriterRef, pathArcRef, uzipRef, bitReversalRef,
    esprimaRef, raphaelRef
];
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
    async function inventory(version = releaseVersion, product = 'core', options) {
        const { entry: entryName, banners: [title] } = productDefinitions[product];
        await writeFile(join(root, 'code', entryName), `!/**\n * ${title} v${version} (2026-09-20)\n */`);
        await pipeline(
            gulp.src([`code/${entryName}`, 'code/lib/**'], { cwd: root, base: root }),
            zip('core.zip'),
            gulp.dest(root)
        );
        return readZip(join(root, 'core.zip'), product, options);
    }

    function locations(result, component) {
        return result.components.find(c => c.name === component)
            .evidence.occurrences.map(({ location }) => location).sort();
    }

    function assertZlibOccurrences(result, expectedLocations) {
        assert.deepEqual(locations(result, zlibName), expectedLocations);
        assert.deepEqual(result.dependencies.filter(({ dependsOn }) => dependsOn.includes(zlibRef))
            .map(({ ref }) => ref), [pakoRef]);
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
    assert.equal(verified.components.length, 34);
    assert(!Object.hasOwn(verified, 'supplierRuntimeRequirements'));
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
        if (expectedName === 'BMPDecoder.js') {
            assert.deepEqual(component.licenses, [{ license: {
                id: 'MIT', url: 'https://github.com/shaozilee/bmp-js/blob/a93b7b4d1afeeb2a52c3bb96969e158d6403a142/LICENSE'
            } }]);
            assert.equal(properties.get('highcharts:copied-source:mapped-spans:code/lib/jspdf.src.js'), '7356');
            assert.equal(properties.get('highcharts:copied-source:mapped-spans:code/lib/jspdf.js'), '4319');
        }
        if (expectedName === 'rc4.js') {
            assert.deepEqual(component.licenses, [
                { license: { name: 'FPDF', url: 'https://www.fpdf.org/en/script/script37.php' } }
            ]);
        }
        if (expectedName === 'md5.js') {
            assert.deepEqual(component.licenses, [{ license: md5Notice }]);
            assert.equal(properties.get('highcharts:copied-source:license-status'), 'unresolved');
            assert.match(properties.get('highcharts:copied-source:license-notice'),
                /terms for Leong's modifications remain unresolved/u);
            assert(component.externalReferences.some(({ url, hashes }) => url === md5Notice.url &&
                hashes?.[0].content === '63f3f353fe523d5efb7ee69edb345eccff8ce7cf14b44bf8744bec6889f4113e'));
            assert(component.externalReferences.some(({ type, hashes }) => type === 'distribution' &&
                hashes?.[0].content === 'f2d81cd43cb15b053ea84968d49c1df5a4d9894f07fb2dd0299b6dc9e0a82258'));
        }
        if (expectedName === 'rgbcolor.js') {
            assert.deepEqual(component.licenses, [{ license: rgbNotice }]);
            assert(!properties.has('highcharts:copied-source:license-status'));
            assert.match(properties.get('highcharts:copied-source:license-notice'), /Use it if you like it/u);
            assert(component.externalReferences.some(({ type, hashes }) => type === 'distribution' &&
                hashes?.[0].content === 'cf4c9b52f2b4d21f00a95d0f281537f354f891b53f9df6c4439c093a2e631af9'));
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
    const svgRgbcolor = verified.components.find(c => c['bom-ref'] === svgRgbColorRef);
    assert.equal(svgRgbcolor.name, 'rgbcolor.ts');
    assert(!Object.hasOwn(svgRgbcolor, 'version'));
    assert(!Object.hasOwn(svgRgbcolor, 'purl'));
    assert.deepEqual(svgRgbcolor.licenses, [{ license: rgbNotice }]);
    assert(svgRgbcolor.externalReferences.some(({ url, hashes }) => url === rgbNotice.url &&
        hashes?.[0].content === '722cf4975074c6450b551bffcdd7de0428fb55c30127ea38286608ea4bcc0aab'));
    const svgProperties = new Map(svgRgbcolor.properties.map(({ name, value }) => [name, value]));
    assert(!svgProperties.has('highcharts:copied-source:license-status'));
    assert.equal(svgProperties.get('highcharts:copied-source:mapped-spans:code/lib/svg2pdf.src.js'), '9038');
    assert.equal(svgProperties.get('highcharts:copied-source:mapped-spans:code/lib/svg2pdf.js'), '762');
    const svgLocations = ['code/lib/svg2pdf.js', 'code/lib/svg2pdf.src.js'];
    const svgComponent = result => result.components.find(c => c.name === 'svg2pdf.js');
    const jsPdfComponent = result => result.components.find(c => c.name === 'jspdf');
    const replayPrefix = 'highcharts:pdf-source-replay:';
    const svgReplayProperties = new Map(svgComponent(verified).properties.map(({ name, value }) => [name, value]));
    assert.equal(svgReplayProperties.get(replayPrefix + 'source-count'), '56');
    assert.equal(svgReplayProperties.get(replayPrefix + 'package-source-count'), '11');
    assert.equal(svgReplayProperties.get(replayPrefix + 'source-cohort-sha256'),
        vendor.copiedSvg2Pdf.sourceReplay.sourceCohortSha256);
    for (const file of svgLocations) {
        assert.equal(svgReplayProperties.get(replayPrefix + 'map-sha256:' + file), vendor.copiedSvg2Pdf.files[file].mapSha256);
    }
    assert(svgComponent(verified).externalReferences.some(({ type, url }) =>
        type === 'vcs' && url.endsWith(vendor.copiedSvg2Pdf.revision)));
    const jsPdfReplayProperties = new Map(jsPdfComponent(verified).properties.map(({ name, value }) => [name, value]));
    assert.equal(jsPdfReplayProperties.get(replayPrefix + 'source-count'), '46');
    assert.equal(jsPdfReplayProperties.get(replayPrefix + 'package-source-count'), '15');
    assert.equal(jsPdfReplayProperties.get(replayPrefix + 'package-source-cohort-sha256'),
        vendor.copiedJsPdf.sourceReplay.packageSourceCohortSha256);
    assert.equal(jsPdfReplayProperties.get(replayPrefix + 'build-timestamp'), '2026-03-17T11:11:27.056Z');
    for (const file of jsPdfLocations) {
        assert.equal(jsPdfReplayProperties.get(replayPrefix + 'map-sha256:' + file),
            vendor.copiedJsPdf.files[file].mapSha256);
    }
    for (const [path, sha256] of Object.entries(vendor.copiedJsPdf.sourceReplay.transformedSourceSha256)) {
        assert.equal(jsPdfReplayProperties.get(replayPrefix + 'transformed-source-sha256:' + path.slice(3)), sha256);
    }
    assert.deepEqual(locations(verified, 'rgbcolor.ts'), svgLocations);
    assert.deepEqual(verified.dependencies.filter(node => node.dependsOn.includes(svgRgbColorRef)).map(node => node.ref),
        ['pkg:npm/svg2pdf.js@2.7.0']);
    for (const [ref, name, version, sourceSpans, minifiedSpans] of [
        [unicodeDataRef, 'Unicode bidi class data', '8.0.0', '11546', '9175'],
        [adobeMetricsRef, 'Adobe PDF Core 14 font metrics', undefined, '1046', '267'],
        [arabicDataRef, arabicDataName, undefined, '5826', '2061']
    ]) {
        const data = verified.components.find(component => component['bom-ref'] === ref);
        assert.equal(data.name, name);
        assert.equal(data.type, 'data');
        assert.equal(data.version, version);
        assert(!Object.hasOwn(data, 'purl'));
        assert(data.externalReferences.some(({ type, url }) => type === 'vcs' && url.includes('#L')));
        assert.deepEqual(locations(verified, name), jsPdfLocations);
        const properties = new Map(data.properties.map(({ name, value }) => [name, value]));
        assert.equal(properties.get('highcharts:copied-source:mapped-spans:code/lib/jspdf.src.js'), sourceSpans);
        assert.equal(properties.get('highcharts:copied-source:mapped-spans:code/lib/jspdf.js'), minifiedSpans);
        assert(jsPdf.dependsOn.includes(ref));
    }
    const arabicData = verified.components.find(component => component['bom-ref'] === arabicDataRef);
    assert.equal(arabicData.licenses[0].license.id, 'LGPL-3.0-or-later');
    assert(arabicData.externalReferences.some(({ url, hashes }) =>
        url.includes('tecnickcom/TCPDF') &&
        hashes?.[0].content === 'f638dabefa06b48d221be90448e8dec07303bc4fa333913ebe174eb25780153c'));
    assert.deepEqual(arabicData.properties.filter(({ name }) => name === 'highcharts:copied-source:source-lines')
        .map(({ value }) => value), ['24-101', '110-121', '123-129', '132-138', '140-140']);
    for (const [ref, name, parentRef, [minFile, sourceFile], lines, sourceSpans, minifiedSpans, licenses] of [
        [jpegDimensionsRef, jpegDimensionsName, jsPdf.ref, jsPdfLocations, '34-53', '697', '312',
            ['64lines source-code reuse notice']],
        [pdfJsWriterRef, pdfJsWriterName, jsPdf.ref, jsPdfLocations, '211-288', '2044', '1022', ['MIT', 'FPDF']],
        [bitReversalRef, bitReversalName, 'pkg:npm/fflate@0.8.1', jsPdfLocations, '61-64', '178', '109', ['CC-BY-SA-4.0']],
        [esprimaRef, esprimaName, 'pkg:npm/svgpath@2.5.0', svgLocations, '114-173', '1330', '147', ['BSD-2-Clause']],
        [raphaelRef, raphaelName, 'pkg:npm/svgpath@2.5.0', svgLocations, '185-207', '527', '63', ['MIT']]
    ]) {
        const component = verified.components.find(candidate => candidate['bom-ref'] === ref);
        assert.equal(component.type, 'library');
        assert.equal(component.name, name);
        assert(!Object.hasOwn(component, 'version'));
        assert(!Object.hasOwn(component, 'purl'));
        assert.deepEqual(component.licenses?.map(({ license }) => license.id ?? license.name) ?? [], licenses);
        assert.deepEqual(locations(verified, name), [minFile, sourceFile]);
        const properties = new Map(component.properties.map(({ name, value }) => [name, value]));
        assert.equal(properties.get('highcharts:copied-source:source-lines'), lines);
        assert.equal(properties.get(`highcharts:copied-source:mapped-spans:${sourceFile}`), sourceSpans);
        assert.equal(properties.get(`highcharts:copied-source:mapped-spans:${minFile}`), minifiedSpans);
        assert.deepEqual(verified.dependencies.filter(node => node.dependsOn.includes(ref)).map(node => node.ref),
            [parentRef]);
    }
    const jpegDimensions = verified.components.find(component => component['bom-ref'] === jpegDimensionsRef);
    const jpegNoticeUrl = 'https://web.archive.org/web/20100406064657id_/http://www.64lines.com:80/jpeg-width-height';
    assert.deepEqual(jpegDimensions.licenses, [{ license: { name: '64lines source-code reuse notice', url: jpegNoticeUrl } }]);
    assert(jpegDimensions.externalReferences.some(({ type, url, hashes }) => type === 'website' && url === jpegNoticeUrl &&
        hashes?.[0].content === '66e9b254575bdfb1c6e7e77ed7a985a470b1bb4666ceb011c06d65d115b10c7c'));
    assert(jpegDimensions.properties.some(({ name, value }) => name === 'highcharts:copied-source:license-notice' &&
        value.includes('commercial and noncommercial projects')));
    assert(!jpegDimensions.properties.some(({ name }) => name === 'highcharts:copied-source:license-status'));
    const bitReversal = verified.components.find(candidate => candidate['bom-ref'] === bitReversalRef);
    const bitReversalProperties = new Map(bitReversal.properties.map(({ name, value }) => [name, value]));
    assert.equal(bitReversalProperties.get('highcharts:copied-source:upstream-author'), 'ZER0');
    assert.equal(bitReversalProperties.get('highcharts:copied-source:upstream-revision'),
        sources.fflateBitReversal.originEvidence.revisionGuid);
    assert(!bitReversalProperties.has('highcharts:copied-source:origin-status'));
    assert(!bitReversalProperties.has('highcharts:copied-source:license-status'));
    assert.equal(bitReversalProperties.get('highcharts:copied-source:source-region-sha256'),
        sources.fflateBitReversal.sourceRegionSha256);
    assert(bitReversal.externalReferences.some(({ hashes }) =>
        hashes?.some(({ content }) => content === sources.fflateBitReversal.originEvidence.bodySha256)));
    const pathArc = verified.components.find(candidate => candidate['bom-ref'] === pathArcRef);
    assert.deepEqual(pathArc.externalReferences.find(({ type }) => type === 'distribution'),
        sources.pathArcUtils.originReferences[0]);
    assert(!pathArc.properties.some(({ name }) =>
        ['highcharts:copied-source:origin-status', 'highcharts:copied-source:license-status'].includes(name)));
    const zlib = verified.components.find(component => component['bom-ref'] === zlibRef);
    assert(zlib.properties.some(({ name, value }) =>
        name === 'highcharts:copied-source:upstream-base-version' && value === '1.2.8'));
    assert(zlib.properties.some(({ name, value }) =>
        name === 'highcharts:copied-source:upstream-sync-version' && value === '1.2.12'));
    assert.equal(zlib.externalReferences[0].hashes[0].content, vendor.packages['pako@2.1.0'].sha512);
    for (const [ref, name, parentRef, regions, sourceSpans, minifiedSpans, licenses] of [
        [pdfkitRef, pdfkitName, jsPdf.ref,
            sources.pdfkitTrueType.sourceRegions.map(lines => lines.join('-')), '18166', '11709', ['MIT']],
        [pathArcRef, pathArcName, jsPdf.ref, ['2495-2526', '2535-2566'], '1422', '466', ['CC-BY-3.0']],
        [uzipRef, uzipName, 'pkg:npm/fflate@0.8.1', ['428-443', '457-485'], '1325', '431', ['MIT']],
        [zlibRef, zlibName, pakoRef,
            vendor.copiedJsPdf.sources.zlibPort.sourceRegions.map(lines => lines.join('-')), '167311', '34997', ['Zlib', 'MIT']]
    ]) {
        const component = verified.components.find(component => component['bom-ref'] === ref);
        assert(!Object.hasOwn(component, 'version'));
        assert(!Object.hasOwn(component, 'purl'));
        assert.deepEqual(component.licenses.map(({ license }) => license.id), licenses);
        assert.deepEqual(component.properties.filter(({ name }) => name === 'highcharts:copied-source:source-lines')
            .map(({ value }) => value), regions);
        assert(component.properties.some(({ name, value }) =>
            name === 'highcharts:copied-source:mapped-spans:code/lib/jspdf.src.js' && value === sourceSpans));
        assert(component.properties.some(({ name, value }) =>
            name === 'highcharts:copied-source:mapped-spans:code/lib/jspdf.js' && value === minifiedSpans));
        assert.deepEqual(locations(verified, name), jsPdfLocations);
        assert.deepEqual(verified.dependencies.filter(node => node.dependsOn.includes(ref)).map(node => node.ref),
            [parentRef]);
    }
    const [fontFamilyAncestor] = verified.components.find(c => c.name === 'font-family-papandreou').pedigree.ancestors;
    assert.equal(fontFamilyAncestor.purl, 'pkg:npm/font-family@0.2.0');
    assert(!Object.hasOwn(fontFamilyAncestor, 'evidence'));
    assertNoComponent(verified, fontFamilyAncestor.purl);
    assert.deepEqual(locations(verified, 'fflate'), jsPdfLocations);
    assert.deepEqual(locations(verified, 'tslib'), ['code/lib/svg2pdf.js', 'code/lib/svg2pdf.src.js']);
    const leaves = verified.dependencies.filter(({ dependsOn }) => dependsOn.length === 0);
    assert.deepEqual(leaves.map(({ ref }) => ref).sort(), [
        fileSaverRef,
        webpDecoderRef,
        omggifRef,
        ...newCopiedRefs,
        babelHelpersRef,
        svgRgbColorRef,
        ...dataRefs,
        jpegDimensionsRef,
        pdfkitRef,
        pdfJsWriterRef,
        pathArcRef,
        zlibRef,
        uzipRef,
        bitReversalRef,
        esprimaRef,
        raphaelRef,
        'pkg:npm/cssesc@3.0.0',
        'pkg:npm/font-family-papandreou@0.2.0-patch1',
        'pkg:npm/iobuffer@5.4.0',
        'pkg:npm/specificity@0.4.1',
        'pkg:npm/tslib@2.4.0'
    ].sort());

    const output = join(root, 'reports');
    const downloads = join(root, 'downloads');
    await Promise.all([mkdir(output), mkdir(downloads)]);
    const archives = new Map();
    const files = [];
    const existingEvidence = withoutComponents(verified, coreCopiedRefs);
    existingEvidence.components = existingEvidence.components.map(component => {
        const { pedigree, ...report } = component;
        if (['jspdf', 'svg2pdf.js'].includes(report.name)) {
            const { properties, externalReferences, ...packageEvidence } = report;
            return { ...packageEvidence, externalReferences: externalReferences.filter(({ type }) => type !== 'vcs') };
        }
        return report;
    });
    for (const product of products) {
        const definition = productDefinitions[product];
        const result = product === 'core' ? verified : await inventory(releaseVersion, product);
        const zipName = product === 'core' ? 'Highcharts' : definition.name.replaceAll(' ', '-');
        const bytes = product === 'core' ? archive : await readFile(join(root, 'core.zip'));
        archives.set(`https://code.highcharts.com/zips/${zipName}-${releaseVersion}.zip`, bytes);
        files.push([definition.entry, result.entrySha256]);
        const expected = product === 'core' ? verified : existingEvidence;
        assert.deepEqual(result.components, expected.components);
        assert.deepEqual(result.dependencies, expected.dependencies);

        for (const version of ['13.1.0', `${releaseVersion}-modified`]) {
            const otherVersion = await inventory(version, product);
            assert.equal(otherVersion.version, version);
            assertNoComponent(otherVersion, fileSaverRef);
            assertNoComponent(otherVersion, omggifRef);
            assertNoComponent(otherVersion, webpDecoderRef);
            assertNoComponent(otherVersion, zlibRef);
            for (const ref of coreCopiedRefs) {
                assertNoComponent(otherVersion, ref);
            }
            assert.deepEqual(locations(otherVersion, 'fflate'), locations(verified, 'fflate'));
        }
    }
    t.mock.method(globalThis, 'fetch', async url => {
        const href = String(url);
        if (href === 'https://code.highcharts.com/products.json') {
            return Response.json({});
        }
        const zipUrl = href.replace(/\.sha512$/u, '');
        const bytes = archives.get(zipUrl);
        assert(bytes, `Unexpected fixture URL ${url}`);
        if (href === zipUrl) {
            return new Response(bytes);
        }
        const digest = createHash('sha512').update(bytes).digest('hex');
        return new Response(`${digest}  ${basename(new URL(zipUrl).pathname)}\n`);
    });
    const records = Object.fromEntries(products.map(product => [product, { artifacts: [] }]));
    const npm = {
        manifest: { name: 'highcharts', version: verified.version },
        version: verified.version,
        files,
        sha256: 'a'.repeat(64)
    };
    await analyzeRelease(products, { npm }, downloads, output, records);
    const [npmArtifact] = records.core.artifacts;
    assert(!Object.hasOwn(npmArtifact, 'supplierRuntimeRequirements'));
    const npmBom = JSON.parse(await readFile(join(output, npmArtifact.sbom), 'utf8'));
    assertNoComponent(npmBom, fileSaverRef);
    assertNoComponent(npmBom, omggifRef);
    assertNoComponent(npmBom, webpDecoderRef);
    assertNoComponent(npmBom, zlibRef);
    assertNoComponent(npmBom, pakoRef);
    for (const ref of coreCopiedRefs) {
        assertNoComponent(npmBom, ref);
    }
    for (const [product, record] of Object.entries(records)) {
        assert(!Object.hasOwn(record, 'error'));
        assert.deepEqual(record.artifacts.map(artifact => artifact.channel), ['npm', 'zip']);
        assert.equal(record.artifacts[0], npmArtifact);
        const zipArtifact = record.artifacts[1];
        const zipBom = JSON.parse(await readFile(join(output, zipArtifact.sbom), 'utf8'));
        assert.deepEqual(locations(zipBom, fileSaverName), jsPdfLocations);
        assert.deepEqual(locations(zipBom, omggifName), jsPdfLocations);
        assert.deepEqual(locations(zipBom, webpDecoderName), jsPdfLocations);
        assert.deepEqual(zipBom.components.find(component => component['bom-ref'] === webpDecoderRef),
            verified.components.find(component => component['bom-ref'] === webpDecoderRef));
        assertZlibOccurrences(zipBom, jsPdfLocations);
        assert.deepEqual(zipBom.components.find(component => component['bom-ref'] === zlibRef), zlib);
        if (product === 'core') {
            for (const name of scopedJsPdfSources) {
                assert.deepEqual(locations(zipBom, name), jsPdfLocations);
            }
            assert.deepEqual(locations(zipBom, '@babel/helpers'), jsPdfLocations);
            assert.deepEqual(locations(zipBom, 'rgbcolor.ts'), svgLocations);
            assert.deepEqual(zipBom.dependencies, verified.dependencies);
            assert.deepEqual(zipArtifact.supplierRuntimeRequirements.map(({ name, optional, resolution }) =>
                [name, optional, resolution.status]), [
                ['html2canvas', true, 'external'], ['dompurify', true, 'external'],
                ['canvg', true, 'external'], ['jspdf', false, 'shipped']
            ]);
            for (const { caller, ...requirement } of zipArtifact.supplierRuntimeRequirements) {
                const component = zipBom.components.find(item => item['bom-ref'] === caller);
                const property = component.properties.find(item => item.name === 'highcharts:umd-runtime:' + requirement.name);
                assert.deepEqual(JSON.parse(property.value), requirement);
                if (requirement.optional) {
                    assert(!zipBom.components.some(item => item.name === requirement.name));
                    assert(!Object.hasOwn(requirement.resolution, 'version'));
                } else {
                    assert.equal(caller, 'pkg:npm/svg2pdf.js@2.7.0');
                    assert.equal(requirement.resolution.version, '4.2.1');
                    assert.equal(requirement.resolution.componentRef, 'pkg:npm/jspdf@4.2.1');
                    assert.deepEqual(requirement.resolution.files.map(({ location }) => location).sort(), jsPdfLocations);
                }
            }
        } else {
            assert(!Object.hasOwn(zipArtifact, 'supplierRuntimeRequirements'));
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
            assert.deepEqual(locations(partial, webpDecoderName), ['code/lib/' + retained]);
            assertZlibOccurrences(partial, ['code/lib/' + retained]);
            assert.deepEqual(locations(partial, 'pako'), ['code/lib/' + retained]);
            if (product === 'core') {
                for (const name of scopedJsPdfSources) {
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
                assert.deepEqual(locations(partial, webpDecoderName), ['code/lib/' + retained]);
                assertZlibOccurrences(partial, ['code/lib/' + retained]);
                assert.deepEqual(locations(partial, 'pako'), jsPdfLocations);
                if (product === 'core') {
                    for (const name of scopedJsPdfSources) {
                        assert.deepEqual(locations(partial, name), ['code/lib/' + retained]);
                        assert(partial.notes.some(note => note.includes(`${name} attribution unavailable for ${location}`) &&
                            note.includes('Supplier map SHA-256 differs')));
                    }
                    assert.deepEqual(locations(partial, '@babel/helpers'), jsPdfLocations);
                    const props = new Map(jsPdfComponent(partial).properties.map(({ name, value }) => [name, value]));
                    assert(props.has(replayPrefix + 'map-sha256:code/lib/' + retained));
                    assert(!props.has(replayPrefix + 'map-sha256:' + location));
                }
                assert(partial.notes.some(note => note.includes(`${omggifName} attribution unavailable for ${location}`) &&
                    note.includes('Supplier map SHA-256 differs')));
                assert(partial.notes.some(note => note.includes(`${webpDecoderName} attribution unavailable for ${location}`) &&
                    note.includes('Supplier map SHA-256 differs')));
                assert(partial.notes.some(note => note.includes(`${zlibName} attribution unavailable for ${location}`) &&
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
        [sources.omggif, omggifRef, products], [sources.webpDecoder, webpDecoderRef, products],
        [sources.jpegEncoder, newCopiedRefs[0], ['core']],
        [sources.arabicPresentationData, arabicDataRef, ['core']],
        [sources.jpegDimensions, jpegDimensionsRef, ['core']],
        [sources.pdfkitTrueType, pdfkitRef, ['core']],
        [sources.pdfJsImageWriter, pdfJsWriterRef, ['core']],
        [sources.pathArcUtils, pathArcRef, ['core']],
        [sources.zlibPort, zlibRef, products],
        [sources.uzipHuffman, uzipRef, ['core']],
        [sources.fflateBitReversal, bitReversalRef, ['core']],
        ...vendor.copiedSvg2Pdf.nestedSources.map((source, index) => [source, [esprimaRef, raphaelRef][index], ['core']])
    ]) {
        const { sourceSha256 } = source;
        source.sourceSha256 = '0'.repeat(64);
        try {
            for (const product of scopedProducts) {
                const partial = await inventory(releaseVersion, product);
                const expected = withoutComponents(product === 'core' ? verified : existingEvidence, [omittedRef]);
                assert.deepEqual(partial.components, expected.components);
                assert.deepEqual(partial.dependencies, expected.dependencies);
                for (const location of [esprimaRef, raphaelRef].includes(omittedRef) ? svgLocations : jsPdfLocations) {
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

    const [svgMin, svgSource] = svgLocations;
    const svgMember = join(root, svgMin);
    const originalSvg = await readFile(svgMember);
    await writeFile(svgMember, 'changed svg2pdf bytes');
    try {
        const partial = await inventory();
        assert.deepEqual(locations(partial, 'rgbcolor.ts'), [svgSource]);
        assert.deepEqual(locations(partial, esprimaName), [svgSource]);
        assert.deepEqual(locations(partial, raphaelName), [svgSource]);
        assert.deepEqual(locations(partial, '@babel/helpers'), jsPdfLocations);
        assert.deepEqual(locations(partial, 'JPEGEncoder.js'), jsPdfLocations);
        const props = new Map(svgComponent(partial).properties.map(({ name, value }) => [name, value]));
        assert(props.has(replayPrefix + 'map-sha256:' + svgSource));
        assert(!props.has(replayPrefix + 'map-sha256:' + svgMin));
    } finally {
        await writeFile(svgMember, originalSvg);
    }
    const { files: svgFiles } = vendor.copiedSvg2Pdf;
    const svgMapPath = join(dirname(require.resolve('svg2pdf.js')), svgFiles[svgMin].supplierFile + '.map');
    const svgMapUrl = pathToFileURL(svgMapPath).href;
    const readOriginal = readFile;
    const staleSvgMap = t.mock.method(require('node:fs/promises'), 'readFile', (path, ...args) => (
        String(path) === svgMapUrl ? Promise.resolve(Buffer.from('{}')) : readOriginal(path, ...args)
    ));
    syncBuiltinESMExports();
    try {
        const partial = await inventory();
        assert.deepEqual(locations(partial, 'rgbcolor.ts'), [svgSource]);
        assert.deepEqual(locations(partial, esprimaName), [svgSource]);
        assert.deepEqual(locations(partial, raphaelName), [svgSource]);
        assert.deepEqual(locations(partial, 'tslib'), svgLocations);
        assert.deepEqual(locations(partial, 'JPEGEncoder.js'), jsPdfLocations);
        const props = new Map(svgComponent(partial).properties.map(({ name, value }) => [name, value]));
        assert(props.has(replayPrefix + 'map-sha256:' + svgSource));
        assert(!props.has(replayPrefix + 'map-sha256:' + svgMin));
        assert(partial.notes.some(note => note.includes(`rgbcolor.ts attribution unavailable for ${svgMin}`) &&
            note.includes('Supplier map SHA-256 differs')));
    } finally {
        staleSvgMap.mock.restore();
        syncBuiltinESMExports();
    }

    const jsPdfPaths = jsPdfLocations.map(path => join(root, path));
    const originalJsPdf = await Promise.all(jsPdfPaths.map(path => readFile(path)));
    const publishedOptions = { indexFiles: true, replayArchiveBundles: true, bundle: { files: [] } };
    try {
        await writeFile(jsPdfPaths[0], 'changed jsPDF minified bytes');
        const oneMatch = await inventory(releaseVersion, 'core', publishedOptions);
        const peer = oneMatch.supplierRuntimeRequirements.find(({ name }) => name === 'jspdf');
        assert.deepEqual(peer.resolution.files.map(({ location }) => location), [jsPdfLocations[1]]);
        assert.equal(peer.resolution.status, 'shipped');
        assert(oneMatch.supplierRuntimeRequirements.filter(({ optional }) => optional).every(({ files }) =>
            files.length === 1 && files[0].location === jsPdfLocations[1]));
        for (const status of ['unverified', 'external']) {
            for (const path of jsPdfPaths) {
                if (status === 'unverified') {
                    await writeFile(path, 'changed jsPDF bytes');
                } else {
                    await rm(path);
                }
            }
            const partial = await inventory(releaseVersion, 'core', publishedOptions);
            assert.deepEqual(partial.supplierRuntimeRequirements.map(({ caller, name, resolution }) =>
                [caller, name, resolution.status]), [['pkg:npm/svg2pdf.js@2.7.0', 'jspdf', status]]);
            assertNoComponent(partial, 'pkg:npm/jspdf@4.2.1');
        }
    } finally {
        await Promise.all(jsPdfPaths.map((path, index) => writeFile(path, originalJsPdf[index])));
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

test('requires a positive generated span in every region of an adaptation', async () => {
    const { files, sources: { fflateBitReversal, uzipHuffman } } = vendor.copiedJsPdf;
    const { supplierFile, mapSha256 } = files['code/lib/jspdf.js'];
    const dist = dirname(require.resolve('jspdf'));
    const map = await readFile(join(dist, supplierFile + '.map'));
    const evidence = { ...uzipHuffman, supplierFile, mapSha256 };
    const [firstRegion] = uzipHuffman.sourceRegions;
    assert.equal(verifyMappedSource(map, evidence), 431);
    assert.equal(verifyMappedSource(map, { ...evidence, sourceRegions: [firstRegion] }), 198);
    assert.throws(() => verifyMappedSource(map, { ...evidence, sourceRegions: [firstRegion, [1, 1]] }),
        /no generated spans/u);
    const bitReversal = { ...fflateBitReversal, supplierFile, mapSha256 };
    assert.equal(verifyMappedSource(map, bitReversal), 109);
    assert.throws(() => verifyMappedSource(map, { ...bitReversal, sourceRegionSha256: '0'.repeat(64) }),
        /Supplier map source region does not match/u);
});

test('binds the cited bit-reversal revision to the author, terms and exact compiler map regions', async () => {
    const { files, sources: { fflateBitReversal } } = vendor.copiedJsPdf;
    const dist = dirname(require.resolve('jspdf'));
    const builds = await Promise.all(Object.entries(files).map(async ([location, { supplierFile }]) => ({
        location, map: JSON.parse(await readFile(join(dist, supplierFile + '.map')))
    })));
    const origin = fflateBitReversal.originEvidence;
    const upstreamStages = [
        [1, '55555555', 'AAAAAAAA'], [2, '33333333', 'CCCCCCCC'], [4, '0F0F0F0F', 'F0F0F0F0'],
        [8, '00FF00FF', 'FF00FF00'], [16, '0000FFFF', 'FFFF0000']
    ];
    const body = '<pre><code>boxed fixture</code></pre><pre><code>' +
        upstreamStages.map(([shift, left, right]) => `(x &amp; 0x${left}) &lt;&lt; ${shift} | (x &amp; 0x${right}) &gt;&gt; ${shift};`).join('\n') +
        '</code></pre>';
    const bodySha256 = createHash('sha256').update(body).digest('hex');
    const evidence = { ...fflateBitReversal, originEvidence: { ...origin, bodySha256 } };
    const revision = {
        post_id: origin.postId,
        revision_number: origin.revisionNumber,
        revision_guid: origin.revisionGuid,
        creation_date: origin.creationDate,
        content_license: origin.contentLicense,
        user: { user_id: origin.authorId, display_name: origin.author },
        body
    };
    assert.deepEqual(verifyFflateBitReversal({ items: [revision] }, builds, evidence), [
        { location: 'code/lib/jspdf.src.js', spans: 178 },
        { location: 'code/lib/jspdf.js', spans: 109 }
    ]);
    for (const [change, failure] of [
        [{ revision_guid: 'another-revision' }, /answer revision/u],
        [{ creation_date: 0 }, /answer revision/u],
        [{ user: { ...revision.user, user_id: 0 } }, /reversal author/u],
        [{ content_license: 'MIT' }, /reversal license/u],
        [{ body: body + '\n' }, /body SHA-256/u]
    ]) {
        assert.throws(() => verifyFflateBitReversal({ items: [{ ...revision, ...change }] }, builds, evidence), failure);
    }
    const wrongMask = body.replace('55555555', '55555554');
    const wrongMaskEvidence = {
        ...evidence,
        originEvidence: { ...origin, bodySha256: createHash('sha256').update(wrongMask).digest('hex') }
    };
    assert.throws(() => verifyFflateBitReversal({ items: [{ ...revision, body: wrongMask }] }, builds, wrongMaskEvidence),
        /mask-and-shift stages differ/u);
    const replaced = structuredClone(builds[0]);
    const index = replaced.map.sources.indexOf(fflateBitReversal.sourcePath);
    replaced.map.sourcesContent[index] = replaced.map.sourcesContent[index].replace('0x5555', '0x5554');
    assert.throws(() => verifyFflateBitReversal({ items: [revision] }, [replaced], evidence), /source SHA-256/u);
    replaced.map = { ...builds[0].map, mappings: 'A' };
    assert.throws(() => verifyFflateBitReversal({ items: [revision] }, [replaced], evidence), /no generated spans/u);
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
