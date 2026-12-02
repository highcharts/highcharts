/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { decode } from '@jridgewell/sourcemap-codec';
import scriptsMinify from '../libs/scripts-minify.js';
import { attributeBundle } from './core-bundle.mjs';
import { addMinifiedCompilerHelpers, coreCompilerHelperMember, inventoryCoreCompilerHelpers } from './core-compiler-helpers.mjs';
import { analyzePublishedCoreExamples, publishedCoreExampleMember } from './core-examples.mjs';
import { addCoreEsmGraph } from './core-esm-graph.mjs';
import { analyzePublishedCoreBundles, publishedCoreBundleMember } from './core-published-bundles.mjs';
import { addCoreUmdGraph, observeCoreModuleGraphs } from './core-umd-graph.mjs';
import { inspectZip } from './zip-archive.mjs';

// Supplier tarball and source-map evidence is documented in .github/workflows/nightly.md.
import vendor from './core-zip-vendor.json' with { type: 'json' };

export const productDefinitions = {
    core: {
        name: 'Highcharts Core', banners: ['Highcharts JS'], entry: 'highcharts.js'
    },
    stock: {
        name: 'Highcharts Stock', banners: ['Highcharts Stock', 'Highchart Stock', 'Highstock JS'], entry: 'highstock.js'
    },
    maps: {
        name: 'Highcharts Maps', banners: ['Highcharts Maps', 'Highmaps JS'], entry: 'highmaps.js', includesCore: true
    },
    gantt: {
        name: 'Highcharts Gantt', banners: ['Highcharts Gantt JS'], entry: 'highcharts-gantt.js', includesCore: true
    }
};

function assertProductEntries(product, names, directories) {
    for (const other of Object.values(productDefinitions)) {
        if (other === product || (product.includesCore && other === productDefinitions.core)) {
            continue;
        }
        const entry = `code/${other.entry}`;
        const sourceEntry = entry.replace(/\.js$/u, '.src.js');
        if ([entry, sourceEntry].some(path => names.has(path) || directories.has(path))) {
            throw new Error(`Expected a ${product.name} ZIP. Found another product entry point.`);
        }
    }
}

function versionFrom(member, product, mainEntry) {
    const banner = member?.subarray(0, 1024).toString('utf8') ?? '';
    const header = /^\s*[!;]?\/\*[\s\S]*?\*\//u.exec(banner)?.[0] ?? '';
    const [, label, version] =
        /^\s*\* (?:@license )?([A-Za-z ]+) v(\d+\.\d+\.\d+[\w.+-]*)(?=\s|$)/mu.exec(header) ?? [];
    if (!product.banners.includes(label)) {
        throw new Error(`Cannot determine the ${product.name} ZIP version from ${mainEntry}.`);
    }
    return version;
}

function inventoryVendors(digests, includePedigree) {
    const locations = new Map();
    const shipped = new Set();
    const notes = [];

    for (const [location, evidence] of Object.entries(vendor.files)) {
        const observed = digests.get(location);
        if (!observed) {
            notes.push(`${location} is missing. Expected SHA-256 ${evidence.sha256}.`);
            continue;
        }
        if (observed !== evidence.sha256) {
            notes.push(`${location} SHA-256 differs from the supplier evidence. ` +
                `Expected ${evidence.sha256}, observed ${observed}.`);
            continue;
        }
        const id = evidence.package;
        shipped.add(id);
        for (const contained of [id, ...vendor.packages[id].embedded]) {
            const occurrences = locations.get(contained) ?? [];
            occurrences.push({ location });
            locations.set(contained, occurrences);
        }
    }

    const ref = id => `pkg:npm/${id}`;
    const components = [];
    const dependencies = shipped.size ?
        [{ ref: 'product', dependsOn: [...shipped].map(ref) }] : [];
    for (const [id, occurrences] of locations) {
        const [name, version] = id.split('@');
        const pkg = vendor.packages[id];
        const purl = ref(id);
        components.push({
            type: 'library',
            'bom-ref': purl,
            name,
            version,
            purl,
            licenses: [pkg.license.startsWith('(') ?
                { expression: pkg.license } : { license: { id: pkg.license } }],
            externalReferences: [{
                type: 'distribution',
                url: `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`,
                hashes: [{ alg: 'SHA-512', content: pkg.sha512 }]
            }],
            ...(includePedigree && pkg.pedigree && { pedigree: pkg.pedigree }),
            evidence: { occurrences }
        });
        if (pkg.dependencies) {
            dependencies.push({
                ref: purl,
                dependsOn: pkg.dependencies.filter(id => locations.has(id)).map(ref)
            });
        }
    }
    notes.push('Supplier composition evidence covers PDF vendor files matched by SHA-256.');
    return { components, dependencies, notes };
}

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function readSupplierMap(mapBytes, { supplierFile, mapSha256 }) {
    assert.equal(sha256(mapBytes), mapSha256, 'Supplier map SHA-256 differs from pinned evidence.');
    const map = JSON.parse(mapBytes);
    assert(map.version === 3 && map.file === supplierFile && typeof map.mappings === 'string' &&
        Array.isArray(map.sources) && Array.isArray(map.sourcesContent),
        `Supplier map does not describe ${supplierFile}.`);
    const spansBySource = new Map();
    const generatedLines = decode(map.mappings);
    for (const points of generatedLines) {
        for (let i = 1; i < points.length; ++i) {
            const [start, startSource] = points[i - 1];
            const [end, endSource] = points[i];
            if (startSource !== undefined && endSource === startSource && end > start) {
                spansBySource.set(startSource, (spansBySource.get(startSource) ?? 0) + 1);
            }
        }
    }
    return { map, spansBySource, generatedLines };
}

function spansInSourceRegions(generatedLines, index, regions) {
    const counts = regions.map(() => 0);
    const regionsByLine = new Map();
    for (const [region, [first, last]] of regions.entries()) {
        for (let line = first - 1; line < last; ++line) {
            const candidates = regionsByLine.get(line) ?? [];
            candidates.push(region);
            regionsByLine.set(line, candidates);
        }
    }
    for (const points of generatedLines) {
        for (let i = 1; i < points.length; ++i) {
            const [start, startSource, startLine] = points[i - 1];
            const [end, endSource, endLine] = points[i];
            if (startSource === index && endSource === index && end > start) {
                for (const region of regionsByLine.get(startLine) ?? []) {
                    const [first, last] = regions[region];
                    if (endLine + 1 >= first && endLine + 1 <= last) {
                        ++counts[region];
                    }
                }
            }
        }
    }
    return counts;
}

function verifySource({ map, spansBySource, generatedLines }, {
    sourcePath, sourceSha256, sourceLines, sourceRegions, sourceRegionSha256
}) {
    const index = map.sources.indexOf(sourcePath);
    const source = map.sourcesContent[index];
    assert(index >= 0 && index === map.sources.lastIndexOf(sourcePath) && typeof source === 'string' &&
        sha256(source) === sourceSha256, `Supplier map source does not match ${sourcePath}.`);
    if (sourceRegionSha256) {
        const [first, last] = sourceLines;
        const region = source.split('\n').slice(first - 1, last).join('\n') + '\n';
        assert.equal(sha256(region), sourceRegionSha256, `Supplier map source region does not match ${sourcePath}.`);
    }
    const regions = sourceRegions ?? (sourceLines && [sourceLines]);
    const counts = regions ? spansInSourceRegions(generatedLines, index, regions) :
        [spansBySource.get(index) ?? 0];
    assert(counts.length && counts.every(count => count > 0),
        `Supplier map has no generated spans for ${sourcePath} in one or more evidence regions.`);
    return counts.reduce((total, count) => total + count, 0);
}

export function verifyMappedSource(mapBytes, evidence) {
    return verifySource(readSupplierMap(mapBytes, evidence), evidence);
}

function recordCopiedSource(result, { package: packageId, revision, repository }, {
    name, id = name, type = 'library', version, licenses = [], licenseNotice, licenseReferences = [],
    originNotice, originReferences = [], sourcePath, sourceSha256, sourceLines, sourceRegions, sourceRegionSha256,
    sourceReferencePath, sourceReference, builds, properties = []
}) {
    const packageName = packageId.slice(0, packageId.lastIndexOf('@'));
    const ref = `highcharts:copied-source:${packageName}:${id}`;
    const sourceAnchor = sourceLines ? `#L${sourceLines[0]}-L${sourceLines[1]}` : '';
    const sourceFile = sourceReferencePath ?? sourcePath.slice('../'.length);
    result.components.push({
        type,
        'bom-ref': ref,
        name,
        ...(version && { version }),
        ...(licenses.length && { licenses: licenses.map(license => ({ license })) }),
        externalReferences: [
            sourceReference ?? {
                type: 'vcs',
                url: `${repository}/blob/${revision}/${sourceFile}${sourceAnchor}`,
                hashes: [{ alg: 'SHA-256', content: sourceSha256 }]
            },
            ...originReferences,
            ...licenses.flatMap(({ url }) => url ? [{ type: 'license', url }] : []),
            ...licenseReferences.map(reference => ({ type: 'license', ...reference }))
        ],
        properties: [
            { name: 'highcharts:copied-source:revision', value: revision },
            ...(sourceReference ? [
                { name: 'highcharts:copied-source:source-path', value: sourcePath },
                { name: 'highcharts:copied-source:source-sha256', value: sourceSha256 }
            ] : []),
            ...(sourceRegions ?? (sourceLines ? [sourceLines] : [])).map(lines =>
                ({ name: 'highcharts:copied-source:source-lines', value: lines.join('-') })),
            ...(sourceRegionSha256 ? [
                { name: 'highcharts:copied-source:source-region-sha256', value: sourceRegionSha256 }
            ] : []),
            ...properties,
            ...(originNotice ? [
                { name: 'highcharts:copied-source:origin-status', value: 'unresolved' },
                { name: 'highcharts:copied-source:origin-notice', value: originNotice }
            ] : []),
            ...(licenseNotice ? [
                { name: 'highcharts:copied-source:license-status', value: 'unresolved' },
                { name: 'highcharts:copied-source:license-notice', value: licenseNotice }
            ] : []),
            ...builds.flatMap(({ location, mapSha256, spans }) => [
                { name: `highcharts:copied-source:map-sha256:${location}`, value: mapSha256 },
                { name: `highcharts:copied-source:mapped-spans:${location}`, value: String(spans) }
            ])
        ],
        evidence: { occurrences: builds.map(({ location }) => ({ location })) }
    });
    const parent = result.dependencies.find(({ ref }) => ref === `pkg:npm/${packageId}`);
    parent.dependsOn.push(ref);
    result.dependencies.push({ ref, dependsOn: [] });
}

async function addCopiedSources(result, digests, productId, supplier, resolvePackage, sources) {
    const { files } = supplier;
    const copiedSources = sources.filter(({ product }) => !product || product === productId)
        .map(source => ({ ...source, builds: [] }));
    const replayedFiles = [];
    for (const [location, evidence] of Object.entries(files)) {
        const expectedDigest = vendor.files[location].sha256;
        if (digests.get(location) !== expectedDigest || (evidence.sha256 && evidence.sha256 !== expectedDigest)) {
            continue;
        }
        let map;
        try {
            // The release ZIP omits supplier maps. Use the pinned local npm
            // install and verify each map against the upstream tarball evidence.
            const url = new URL(evidence.supplierFile + '.map', import.meta.resolve(resolvePackage));
            map = readSupplierMap(await readFile(url), evidence);
        } catch (error) {
            for (const { name } of copiedSources) {
                result.notes.push(`${name} attribution unavailable for ${location}. ${error.message}`);
            }
            continue;
        }
        if (supplier.sourceReplay && productId === 'core') {
            try {
                verifySourceReplayMap(map, supplier.sourceReplay);
                replayedFiles.push({ location, mapSha256: evidence.mapSha256 });
            } catch (error) {
                result.notes.push(`Supplier replay unavailable for ${location}. ${error.message}`);
            }
        }
        for (const source of copiedSources) {
            try {
                const spans = source.replay ? verifyReplayedSource(map, source, evidence.spans) : verifySource(map, source);
                source.builds.push({ location, mapSha256: evidence.mapSha256, spans });
            } catch (error) {
                result.notes.push(`${source.name} attribution unavailable for ${location}. ${error.message}`);
            }
        }
    }
    for (const source of copiedSources) {
        if (source.builds.length) {
            const { builds, replay } = source;
            recordCopiedSource(result, source.owner ?? supplier, {
                ...source,
                properties: replay ? [
                    { name: 'highcharts:copied-source:typescript-version', value: replay.typescriptVersion },
                    { name: 'highcharts:copied-source:generated-ast-sha256', value: replay.generatedAstSha256 },
                    ...(builds.some(({ location }) => location === 'code/lib/svg2pdf.js') ? [
                        { name: 'highcharts:copied-source:terser-version', value: replay.terserVersion },
                        { name: 'highcharts:copied-source:replay-sha256', value: replay.normalizedSha256 }
                    ] : [])
                ] : source.properties
            });
        }
    }
    if (replayedFiles.length) {
        recordSupplierReplay(result, supplier, replayedFiles);
    }
}

function verifySourceReplayMap({ map, spansBySource }, {
    sourceCount, packageSourceCount, packageSourceCohortSha256, transformedSourceSha256
}) {
    const sourcePaths = map.sources.filter(path => path.startsWith('../src/'));
    const packagePaths = map.sources.filter(path => path.startsWith('../node_modules/'));
    assert(sourcePaths.length === sourceCount && packagePaths.length === packageSourceCount &&
        new Set(map.sources).size === sourceCount + packageSourceCount &&
        spansBySource.size === map.sources.length, 'Supplier replay source coverage differs from the pinned maps.');
    if (packageSourceCohortSha256) {
        const cohorts = packagePaths.sort().map(path => [path, sha256(map.sourcesContent[map.sources.indexOf(path)])]);
        assert.equal(sha256(JSON.stringify(cohorts)), packageSourceCohortSha256, 'Package source replay cohort differs.');
    }
    for (const [path, expected] of Object.entries(transformedSourceSha256 ?? {})) {
        assert.equal(sha256(map.sourcesContent[map.sources.indexOf(path)]), expected, path);
    }
}

function recordSupplierReplay(result, supplier, replayedFiles) {
    const component = result.components.find(candidate => candidate['bom-ref'] === `pkg:npm/${supplier.package}`);
    const {
        rollupVersion, buildTimestamp, sourceCount, packageSourceCount, sourceCohortSha256, packageSourceCohortSha256,
        transformedSourceSha256
    } = supplier.sourceReplay;
    component.externalReferences.push({
        type: 'vcs',
        url: `${supplier.repository}/tree/${supplier.revision}`,
        comment: 'Release-lock replay matched the complete verified UMD files and supplier maps for the listed locations.'
    });
    component.properties = [
        { name: 'highcharts:pdf-source-replay:rollup-version', value: rollupVersion },
        { name: 'highcharts:pdf-source-replay:source-count', value: String(sourceCount) },
        { name: 'highcharts:pdf-source-replay:package-source-count', value: String(packageSourceCount) },
        { name: 'highcharts:pdf-source-replay:source-cohort-sha256', value: sourceCohortSha256 },
        { name: 'highcharts:pdf-source-replay:release-lock-sha256', value: supplier.lockSha256 },
        ...(buildTimestamp ? [{ name: 'highcharts:pdf-source-replay:build-timestamp', value: buildTimestamp }] : []),
        ...(packageSourceCohortSha256 ? [
            { name: 'highcharts:pdf-source-replay:package-source-cohort-sha256', value: packageSourceCohortSha256 }
        ] : []),
        ...Object.entries(transformedSourceSha256 ?? {}).map(([path, digest]) => (
            { name: `highcharts:pdf-source-replay:transformed-source-sha256:${path.slice('../'.length)}`, value: digest }
        )),
        ...replayedFiles.map(({ location, mapSha256 }) => (
            { name: `highcharts:pdf-source-replay:map-sha256:${location}`, value: mapSha256 }
        ))
    ];
}

function verifyReplayedSource({ map, spansBySource }, { sourcePath }, expectedSpans) {
    const index = map.sources.indexOf(sourcePath);
    // These supplier maps omit their TypeScript contents. The pinned
    // compiler and minifier replays were verified against the exact UMDs.
    assert(index >= 0 && index === map.sources.lastIndexOf(sourcePath) &&
        map.sourcesContent[index] === null && expectedSpans > 0 && spansBySource.get(index) === expectedSpans,
        `Supplier map spans do not match the replay evidence for ${sourcePath}.`);
    return expectedSpans;
}

function addGeneratedJsPdfHelpers(result, digests) {
    const { name, version, sha512, files, helpers, replay, definitionSha256 } = vendor.generatedJsPdfHelpers;
    const occurrences = Object.entries(files)
        .filter(([location, digest]) => digests.get(location) === digest && vendor.files[location].sha256 === digest)
        .map(([location]) => ({ location }));
    if (!occurrences.length) {
        return;
    }
    const ref = `pkg:npm/%40babel/helpers@${version}`;
    result.components.push({
        type: 'library', 'bom-ref': ref, name, version, purl: ref,
        licenses: [{ license: { id: 'MIT' } }],
        externalReferences: [{
            type: 'distribution',
            url: `https://registry.npmjs.org/@babel/helpers/-/helpers-${version}.tgz`,
            hashes: [{ alg: 'SHA-512', content: sha512 }]
        }],
        properties: [
            { name: 'highcharts:generated-helpers:definition-sha256', value: definitionSha256 },
            { name: 'highcharts:generated-helpers:definitions', value: helpers.map(helper => helper.name).join(', ') },
            ...(occurrences.some(({ location }) => location === 'code/lib/jspdf.js') ? [
                { name: 'highcharts:generated-helpers:terser-version', value: replay.terserVersion },
                { name: 'highcharts:generated-helpers:replay-sha256', value: replay.normalizedSha256 },
                { name: 'highcharts:generated-helpers:mapped-spans',
                    value: String(helpers.reduce((total, helper) => total + helper.minifiedSpans, 0)) }
            ] : [])
        ],
        evidence: { occurrences }
    });
    const parent = result.dependencies.find(({ ref }) => ref === `pkg:npm/${vendor.copiedJsPdf.package}`);
    parent.dependsOn.push(ref);
    result.dependencies.push({ ref, dependsOn: [] });
}

function addSupplierRuntimeRequirements(result, digests) {
    const suppliers = Object.entries(vendor.umdRuntime);
    const matchedFiles = new Map(suppliers.map(([id, { files }]) => [
        id, Object.entries(files)
            .filter(([location, digest]) => digests.get(location) === digest && vendor.files[location].sha256 === digest)
            .map(([location, sha256]) => ({ location, sha256 }))
    ]));
    const requirements = [];
    for (const [id, { requirements: declared }] of suppliers) {
        const files = matchedFiles.get(id);
        if (!files.length) {
            continue;
        }
        const caller = `pkg:npm/${id}`;
        const component = result.components.find(item => item['bom-ref'] === caller);
        const properties = component.properties ??= [];
        for (const { peer, ...requirement } of declared) {
            const peerFiles = matchedFiles.get(peer);
            let resolution = { status: 'external' };
            if (peerFiles?.length) {
                resolution = {
                    status: 'shipped',
                    componentRef: `pkg:npm/${peer}`,
                    version: peer.slice(peer.lastIndexOf('@') + 1),
                    files: peerFiles
                };
            } else if (peer && Object.keys(vendor.umdRuntime[peer].files).some(path => digests.has(path))) {
                resolution = { status: 'unverified' };
            }
            const evidence = { ...requirement, files, resolution };
            requirements.push({ caller, ...evidence });
            properties.push({
                name: 'highcharts:umd-runtime:' + requirement.name,
                value: JSON.stringify(evidence)
            });
        }
    }
    if (requirements.length) {
        result.supplierRuntimeRequirements = requirements;
        result.notes.push('PDF runtime requirements are recorded on each matching UMD supplier component.');
    }
}

async function readBundle({ entry, sourceEntry, mapEntry }, { files, producer }, members, digests, version) {
    const bundle = members.get('code/' + entry);
    const source = members.get('code/' + sourceEntry);
    const map = members.get('code/' + mapEntry);
    assert(source && map, `Missing ${sourceEntry} or ${mapEntry} in the download ZIP`);
    const packed = new Map(files);
    for (const path of [entry, sourceEntry]) {
        assert.equal(digests.get('code/' + path), packed.get(path), `${path} differs between ZIP and npm`);
    }
    if (producer) {
        for (const [field, expected] of Object.entries({
            entrySha256: digests.get('code/' + entry),
            sourceSha256: digests.get('code/' + sourceEntry),
            mapSha256: digests.get('code/' + mapEntry),
            swcVersion: scriptsMinify.swcVersion
        })) {
            assert.equal(producer[field], expected, `Bundle handoff mismatch for ${entry} (${field})`);
        }
    }
    return attributeBundle({ entry, source, bundle, map, files, version });
}

function addComponents(result, inventory) {
    result.components.push(...inventory.components);
    const root = result.dependencies.find(node => node.ref === 'product');
    for (const dependency of inventory.dependencies) {
        if (root && dependency.ref === 'product') {
            root.dependsOn.push(...dependency.dependsOn);
        } else {
            result.dependencies.push(dependency);
        }
    }
}

async function addArchiveBundleEvidence(result, archive, entry, npmFiles, compilerHelpers) {
    const { summary, zip, npm, webpackRuntime, minifiedCompilerHelpers } = await analyzePublishedCoreBundles({
        zip: archive, npmFiles, version: result.version, compilerHelperRanges: compilerHelpers.sourceRanges
    });
    addMinifiedCompilerHelpers(compilerHelpers, minifiedCompilerHelpers);
    addComponents(result, zip);
    result.archiveBundleEvidence = summary;
    result.webpackRuntimeEvidence = webpackRuntime;
    result.bundleEvidence = { npm };
    const main = summary.entries.find(candidate => candidate.entry === entry);
    if (main?.modules.length) {
        const mainSummary = { ...main, swcVersion: summary.swcVersion };
        delete mainSummary.entry;
        delete mainSummary.npm;
        result.bundleEvidence.summary = mainSummary;
    } else {
        const reason = summary.unavailable.find(candidate => candidate.entry === entry)?.reason ??
            (main ? 'No packed module has a verified generated span.' : `Missing ${entry.replace(/\.js$/u, '.src.js')} or ${entry}.map in the download ZIP.`);
        result.notes.push(`Module attribution unavailable for ${entry}. ${reason}`);
    }
    result.notes.push('The archive bundle summary includes verified source-map spans and coverage gaps for the replay candidates.');
}

export async function readZip(filePath, productId = 'core', { bundle, indexFiles = false, replayArchiveBundles = false } = {}) {
    if (!Object.hasOwn(productDefinitions, productId)) {
        throw new Error(`Unknown chart product ${productId}.`);
    }
    assert(!replayArchiveBundles || (bundle && indexFiles && !bundle.producer),
        'Archive bundle replay requires published npm inputs and a complete ZIP file index.');
    const product = productDefinitions[productId];
    const { entry } = product;
    const mainEntry = `code/${entry}`;
    const sourceEntry = entry.replace(/\.js$/u, '.src.js');
    const mapEntry = entry + '.map';
    const inputs = new Set([mainEntry]);
    if (bundle) {
        inputs.add('code/' + sourceEntry);
        inputs.add('code/' + mapEntry);
    }
    const observer = replayArchiveBundles ? observeCoreModuleGraphs('code/') : undefined;
    const archive = await inspectZip(filePath, {
        include: path => indexFiles || inputs.has(path) || Object.hasOwn(vendor.files, path),
        read: path => inputs.has(path) || (replayArchiveBundles &&
            (publishedCoreBundleMember(path) || publishedCoreExampleMember(path) || coreCompilerHelperMember(path))),
        observer
    });
    const { sha256, files, members, names, directories } = archive;
    assertProductEntries(product, names, directories);
    const digests = new Map(files);
    const version = versionFrom(members.get(mainEntry), product, mainEntry);
    const result = {
        sha256, version,
        entrySha256: digests.get(mainEntry),
        ...(indexFiles && { files }),
        ...inventoryVendors(digests, productId === 'core' && version === vendor.copiedJsPdf.releaseVersion)
    };
    if (version === vendor.copiedJsPdf.releaseVersion) {
        const jsPdf = vendor.copiedJsPdf;
        await addCopiedSources(result, digests, productId, jsPdf, 'jspdf', Object.values(jsPdf.sources));
        if (productId === 'core') {
            addGeneratedJsPdfHelpers(result, digests);
            const svg2pdf = vendor.copiedSvg2Pdf;
            await addCopiedSources(result, digests, productId, svg2pdf, 'svg2pdf.js', [
                { ...svg2pdf.source, replay: svg2pdf.replay },
                ...svg2pdf.nestedSources
            ]);
        }
    }
    if (replayArchiveBundles) {
        const compilerHelpers = inventoryCoreCompilerHelpers({ version, members });
        await addArchiveBundleEvidence(result, archive, entry, bundle.files, compilerHelpers);
        if (productId === 'core' && version === vendor.copiedJsPdf.releaseVersion) {
            addSupplierRuntimeRequirements(result, digests);
            result.notes.push('Unresolved PDF supplier source origins are listed in tools/sbom/core-zip-source-audit.md.');
        }
        const examples = analyzePublishedCoreExamples(archive);
        addComponents(result, examples);
        result.exampleEvidence = examples.summary;
        result.notes.push('Example evidence records executable inline script text and static script and stylesheet references. ' +
            'External resources and dynamically loaded dependencies require separate evidence.');
        addComponents(result, compilerHelpers);
        result.compilerHelperEvidence = compilerHelpers.summary;
        result.notes.push('Compiler helper evidence covers matching bodies in shipped standalone or unminified ES5 JavaScript ' +
            'and positive source-map ranges in the corresponding verified minified files.');
        addCoreEsmGraph(result, { files, members: observer.esmMembers, version, prefix: 'code/' });
        addCoreUmdGraph(result, { files, members: observer.umdMembers, version, prefix: 'code/' });
        return result;
    }
    if (bundle) {
        let evidence;
        try {
            evidence = await readBundle({ entry, sourceEntry, mapEntry }, bundle, members, digests, version);
            assert(evidence.summary.modules.length, `No packed module has a verified generated span in ${entry}`);
        } catch (error) {
            if (bundle.producer) {
                throw error;
            }
            // Published versions can predate this compiler or lack replay inputs.
            result.notes.push(`Module attribution unavailable for ${entry}. ${error.message}`);
            return result;
        }
        addComponents(result, evidence.zip);
        result.bundleEvidence = {
            npm: evidence.npm,
            summary: { ...evidence.summary, swcVersion: scriptsMinify.swcVersion }
        };
        result.notes.push(`Source-map attribution covers code/${entry}. Other bundles require additional evidence.`);
    }
    return result;
}
