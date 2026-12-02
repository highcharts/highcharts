/*
 * Copyright (C) Highsoft AS
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { coreReleaseEvidence } from './core-release-evidence.mjs';
import { addCoreFonts } from './core-fonts.mjs';
import { addCoreEsmGraph } from './core-esm-graph.mjs';
import { addCoreDocumentGraph, inspectArchiveStylesheets } from './core-examples.mjs';
import { addCoreUmdGraph, observeCoreModuleGraphs } from './core-umd-graph.mjs';
import { additionalCoreNpmPaths, analyzeAdditionalCoreNpmBundles } from './core-published-bundles.mjs';
import { productDefinitions, readZip } from './core-zip.mjs';
import { analyzeGridDashboards, analyzeGridDashboardsNpm, gridDashboardsEntryPaths } from './grid-dashboards.mjs';
import { inspectNpmTar } from './npm-archive.mjs';
import { analyzeReact, reactEntryPaths } from './react.mjs';
import { inventory } from './report.mjs';

const packages = {
    core: 'highcharts', stock: 'highcharts', maps: 'highcharts', gantt: 'highcharts',
    dashboards: '@highcharts/dashboards',
    'grid-lite': '@highcharts/grid-lite', 'grid-pro': '@highcharts/grid-pro',
    react: '@highcharts/react', 'grid-lite-react': '@highcharts/grid-lite-react',
    'grid-pro-react': '@highcharts/grid-pro-react', 'react-legacy': 'highcharts-react-official'
};
const zipNames = {
    dashboards: 'Highcharts-Dashboards', 'grid-lite': 'Highcharts-Grid-Lite', 'grid-pro': 'Highcharts-Grid-Pro'
};
const exactVersion = /^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/u;
const indexedCoreVersion = '13.1.1';
const sha256 = data => createHash('sha256').update(data).digest('hex');
const usage = `Usage: node tools/sbom/published.mjs --output NEW_DIR [--product PRODUCT] [--version X.Y.Z]
Products: ${Object.keys(packages).join(', ')}.
Default: current published releases of all products except react-legacy.
An exact version selects one product. Reads official npm and first-party ZIPs.`;

async function download(url, path) {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(120000) });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
    }
    await pipeline(response.body, async function* (source) {
        let size = 0;
        for await (const chunk of source) {
            size += chunk.length;
            assert(size <= 128 * 1024 * 1024, `Archive exceeds 128 MiB: ${url}`);
            yield chunk;
        }
    }, createWriteStream(path, { flags: 'wx' }));
}

export async function readPublishedTarball({ file, name, version, integrity, entryPaths, scanCoreEsm = false }) {
    const bytes = await readFile(file);
    assert.equal(integrity, 'sha512-' + createHash('sha512').update(bytes).digest('base64'),
        `npm integrity mismatch: ${name}@${version}`);
    const graphs = scanCoreEsm ? observeCoreModuleGraphs() : null;
    const stylesheetMembers = new Map();
    const observer = graphs && {
        matches: path => graphs.matches(path) || path.endsWith('.css'),
        visit(path, source, digest) {
            if (path.endsWith('.css')) {
                stylesheetMembers.set(path, source);
            } else {
                graphs.visit(path, source, digest);
            }
        }
    };
    const contents = await inspectNpmTar(bytes, { entryPaths, observer });
    assert.equal(contents.manifest.name, name, 'Packed npm name mismatch');
    assert.equal(contents.manifest.version, version, 'Packed npm version mismatch');
    return {
        ...contents,
        version,
        sha256: sha256(bytes),
        ...(graphs && {
            esmMembers: graphs.esmMembers,
            umdMembers: graphs.umdMembers,
            stylesheetMembers
        })
    };
}

async function readRelease(name, requestedVersion, temp, entryPaths, includeCore) {
    const metadataUrl = `https://registry.npmjs.org/${encodeURIComponent(name)}/${requestedVersion ?? 'latest'}`;
    const response = await fetch(metadataUrl, { redirect: 'error', signal: AbortSignal.timeout(30000) });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${metadataUrl}`);
    }
    const { name: registryName, version, dist } = await response.json();
    assert.equal(registryName, name, 'Registry package name mismatch');
    assert(exactVersion.test(version), 'Invalid registry version');
    if (requestedVersion) {
        assert.equal(version, requestedVersion, 'Registry version mismatch');
    }
    const url = new URL(dist.tarball);
    assert.equal(url.origin, 'https://registry.npmjs.org', 'Unexpected npm tarball origin');
    const file = join(temp, name.split('/').pop() + '.tgz');
    await download(url, file);
    const scanCoreEsm = includeCore && version === indexedCoreVersion;
    const paths = scanCoreEsm ? [...entryPaths, ...additionalCoreNpmPaths] : entryPaths;
    const npm = await readPublishedTarball({ file, name, version, integrity: dist.integrity, entryPaths: paths, scanCoreEsm });
    return { npm, integrity: dist.integrity, url: url.href };
}

async function writeArtifact(output, stem, name, artifact, details, source, summarizeFiles = false, replayedEntries = []) {
    const { components = [], dependencies = [], notes = [], files, ...extra } = details;
    const bom = inventory(name, artifact, components, dependencies);
    if (files) {
        const fileIndex = stem + '-files.json';
        const fileBytes = JSON.stringify(files) + '\n';
        await writeFile(join(output, fileIndex), fileBytes, { flag: 'wx' });
        extra.fileIndexSha256 = sha256(fileBytes);
        extra.fileIndex = fileIndex;
        if (summarizeFiles) {
            const generator = { type: 'application', name: 'Highcharts published product SBOM generator' };
            bom.metadata.timestamp = new Date().toISOString();
            if (process.env.GITHUB_ACTIONS === 'true' &&
                process.env.GITHUB_REPOSITORY === 'highcharts/highcharts' &&
                /^[a-f\d]{40}$/u.test(process.env.GITHUB_SHA ?? '')) {
                generator.version = process.env.GITHUB_SHA;
                generator.externalReferences = [{
                    type: 'vcs',
                    url: 'https://github.com/highcharts/highcharts/blob/' + generator.version + '/tools/sbom/published.mjs'
                }];
                bom.metadata.manufacturer = { name: 'Highsoft AS' };
            }
            bom.metadata.tools = { components: [generator] };
            Object.assign(extra, coreReleaseEvidence(bom, files, source, replayedEntries));
        }
    }
    const content = JSON.stringify(bom, null, 2) + '\n';
    const sbom = stem + '.cdx.json';
    await writeFile(join(output, sbom), content, { flag: 'wx' });
    return { ...source, version: artifact.version, sha256: artifact.sha256, coverage: 'partial',
        sbom, sbomSha256: sha256(content), notes: extra.fileSummary ? [
            ...notes,
            'The file index lists every regular archive member and its SHA-256. ' +
                'Occurrence counts show how many files in each category contain an identified component.',
            'Unattributed bundle code, other JavaScript, and unresolved asset composition require additional evidence.'
        ] : notes, ...extra };
}

async function writeNpm(output, name, release, details, summarizeFiles) {
    const { npm } = release;
    const externalPeers = Object.entries(npm.manifest.peerDependencies ?? {}).map(([peer, range]) => ({
        name: peer, range, optional: npm.manifest.peerDependenciesMeta?.[peer]?.optional === true,
        declaredIn: 'package.json', purpose: peer.startsWith('@types/') ? 'type' : 'runtime'
    }));
    const stem = name.split('/').pop() + '-npm';
    return writeArtifact(output, stem, name, npm, { ...details, files: npm.files }, {
        channel: 'npm', url: release.url, integrity: release.integrity, externalPeers,
        declaredDependencies: npm.manifest.dependencies ?? {},
        declaredOptionalDependencies: npm.manifest.optionalDependencies ?? {}
    }, summarizeFiles);
}

async function analyzeProduct(key, npm, temp, output, record, npmEvidence) {
    const name = packages[key];
    const chart = productDefinitions[key];
    const title = key === 'core' ? 'Highcharts' : (chart?.name.replaceAll(' ', '-') ?? zipNames[key]);
    record.version = npm.version;
    let npmDetails;
    if (!chart) {
        npmDetails = Object.hasOwn(zipNames, key) ?
            await analyzeGridDashboardsNpm({ name, version: npm.version, npm }) :
            analyzeReact({ name, version: npm.version, npm });
        npmEvidence.push(npmDetails);
    }
    if (!title) {
        return;
    }

    const zipUrl = `https://code.highcharts.com/zips/${title}-${npm.version}.zip`;
    const zipPath = join(temp, key + '.zip');
    await download(zipUrl, zipPath);
    const indexFiles = key === 'core' && npm.version === indexedCoreVersion;
    let zip;
    if (chart) {
        zip = await readZip(zipPath, key, { bundle: { files: npm.files }, indexFiles, replayArchiveBundles: indexFiles });
        assert.equal(zip.entrySha256, new Map(npm.files).get(chart.entry), 'Chart entry mismatch between ZIP and npm');
    } else {
        const evidence = await analyzeGridDashboards({ name, version: npm.version, npm, zipPath, npmDetails });
        zip = evidence.zip;
    }
    assert.equal(zip.version, npm.version, 'Published ZIP version mismatch');
    if (chart) {
        record.matchedEntry = { npm: chart.entry, zip: 'code/' + chart.entry, sha256: zip.entrySha256 };
    }
    const { version, sha256: digest, archiveBundleEvidence, ...details } = zip;
    const bundleEvidence = chart && details.bundleEvidence;
    if (bundleEvidence) {
        delete details.bundleEvidence;
        npmEvidence.push(bundleEvidence.npm);
    }
    if (indexFiles) {
        addCoreFonts(details, details.files);
        addCoreDocumentGraph(details, { files: details.files, ...details.exampleEvidence });
    }
    record.artifacts.push(await writeArtifact(output, key + '-zip', chart?.name ?? title.replaceAll('-', ' '),
        { version, sha256: digest }, details, { channel: 'zip', url: zipUrl }, indexFiles, archiveBundleEvidence?.entries));
    if (bundleEvidence?.summary) {
        record.bundleEvidence = bundleEvidence.summary;
    }
    if (archiveBundleEvidence) {
        record.archiveBundleEvidence = archiveBundleEvidence;
    }
}

function combinedNpmDetails(chart, npmEvidence) {
    const fallback = {
        components: [],
        dependencies: [],
        notes: ['Packed files and declared peers verified. Bundled composition is partial.']
    };
    if (!npmEvidence.length || !chart) {
        return npmEvidence[0] ?? fallback;
    }

    const modules = new Map();
    for (const { components } of npmEvidence) {
        for (const component of components) {
            const ref = component['bom-ref'];
            const existing = modules.get(ref);
            if (!existing) {
                modules.set(ref, component);
                continue;
            }
            const occurrences = [...existing.evidence.occurrences, ...component.evidence.occurrences];
            const byLocation = new Map(occurrences.map(occurrence => [occurrence.location, occurrence]));
            modules.set(ref, {
                ...existing,
                evidence: { occurrences: [...byLocation.values()] }
            });
        }
    }
    return {
        ...fallback,
        components: [...modules.values()],
        dependencies: modules.size ? [{ ref: 'product', dependsOn: [...modules.keys()] }] : []
    };
}

export async function analyzeRelease(keys, release, temp, output, records) {
    const npmEvidence = [];
    for (const key of keys) {
        try {
            await analyzeProduct(key, release.npm, temp, output, records[key], npmEvidence);
        } catch (error) {
            records[key].error = error.message;
        }
    }

    // All selected products from this tarball reference the same finalized npm SBOM.
    const firstKey = keys[0];
    const summarizeFiles = keys.includes('core') && release.npm.version === indexedCoreVersion;
    if (summarizeFiles) {
        const additional = await analyzeAdditionalCoreNpmBundles(release.npm);
        npmEvidence.push(...additional.inventories);
        records.core.additionalNpmBundleEvidence = additional.summary;
    }
    const details = combinedNpmDetails(productDefinitions[firstKey], npmEvidence);
    if (summarizeFiles && release.npm.esmMembers) {
        const { files, esmMembers: members, version } = release.npm;
        addCoreEsmGraph(details, { files, members, version });
    }
    if (summarizeFiles && release.npm.umdMembers) {
        const { files, umdMembers: members, version } = release.npm;
        addCoreUmdGraph(details, { files, members, version });
    }
    if (summarizeFiles && release.npm.stylesheetMembers) {
        const { files, stylesheetMembers } = release.npm;
        const stylesheets = inspectArchiveStylesheets(files, stylesheetMembers);
        addCoreDocumentGraph(details, { files, stylesheets });
        details.stylesheetEvidence = stylesheets;
    }
    const artifact = await writeNpm(output, packages[firstKey], release, details, summarizeFiles);
    for (const key of keys) {
        records[key].artifacts.unshift(artifact);
    }
}

async function run() {
    const { values } = parseArgs({ options: {
        product: { type: 'string' }, version: { type: 'string' }, output: { type: 'string' },
        help: { type: 'boolean' }
    } });
    if (values.help) {
        console.log(usage);
        return;
    }
    const { product, version, output } = values;
    assert(output && (!product || Object.hasOwn(packages, product)) &&
        (!version || (product && exactVersion.test(version))), usage);
    const selected = product ? [product] : Object.keys(packages).filter(key => key !== 'react-legacy');
    await mkdir(output);
    const temp = await mkdtemp(join(tmpdir(), 'highcharts-release-sbom-'));
    const products = Object.fromEntries(selected.map(key => [key, { name: packages[key], artifacts: [] }]));
    const index = { source: 'published', products };
    try {
        for (const [name, keys] of Object.entries(Object.groupBy(selected, key => packages[key]))) {
            try {
                const firstKey = keys[0];
                let paths = [];
                if (Object.hasOwn(zipNames, firstKey)) {
                    paths = gridDashboardsEntryPaths(name);
                } else if (!productDefinitions[firstKey]) {
                    paths = reactEntryPaths(name);
                }
                const release = await readRelease(name, version, temp, paths, keys.includes('core'));
                await analyzeRelease(keys, release, temp, output, products);
            } catch (error) {
                for (const key of keys) {
                    products[key].error ??= error.message;
                }
            }
        }
        for (const [key, record] of Object.entries(products)) {
            if (record.error) {
                console.error(`${key}: ${record.error}`);
                process.exitCode = 1;
            }
        }
        await writeFile(join(output, 'index.json'), JSON.stringify(index, null, 2) + '\n', { flag: 'wx' });
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    run().catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
}
