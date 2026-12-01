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

export async function readPublishedTarball({ file, name, version, integrity, entryPaths }) {
    const bytes = await readFile(file);
    assert.equal(integrity, 'sha512-' + createHash('sha512').update(bytes).digest('base64'),
        `npm integrity mismatch: ${name}@${version}`);
    const contents = await inspectNpmTar(bytes, { entryPaths });
    assert.equal(contents.manifest.name, name, 'Packed npm name mismatch');
    assert.equal(contents.manifest.version, version, 'Packed npm version mismatch');
    return { ...contents, version, sha256: sha256(bytes) };
}

async function readRelease(name, requestedVersion, temp, entryPaths) {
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
    const npm = await readPublishedTarball({ file, name, version, integrity: dist.integrity, entryPaths });
    return { npm, integrity: dist.integrity, url: url.href };
}

async function writeArtifact(output, stem, name, artifact, details, source) {
    const { components = [], dependencies = [], notes = [], files, ...extra } = details;
    if (files) {
        const fileIndex = stem + '-files.json';
        const fileBytes = JSON.stringify(files) + '\n';
        await writeFile(join(output, fileIndex), fileBytes, { flag: 'wx' });
        extra.fileIndexSha256 = sha256(fileBytes);
        extra.fileIndex = fileIndex;
    }
    const bom = inventory(name, artifact, components, dependencies);
    const content = JSON.stringify(bom, null, 2) + '\n';
    const sbom = stem + '.cdx.json';
    await writeFile(join(output, sbom), content, { flag: 'wx' });
    return { ...source, version: artifact.version, sha256: artifact.sha256, coverage: 'partial',
        sbom, sbomSha256: sha256(content), notes, ...extra };
}

async function writeNpm(output, name, release, details) {
    if (release.artifact) {
        return release.artifact;
    }
    const { npm } = release;
    const externalPeers = Object.entries(npm.manifest.peerDependencies ?? {}).map(([peer, range]) => ({
        name: peer, range, optional: npm.manifest.peerDependenciesMeta?.[peer]?.optional === true,
        declaredIn: 'package.json', purpose: peer.startsWith('@types/') ? 'type' : 'runtime'
    }));
    const stem = name.split('/').pop() + '-npm';
    release.artifact = await writeArtifact(output, stem, name, npm, { ...details, files: npm.files }, {
        channel: 'npm', url: release.url, integrity: release.integrity, externalPeers,
        declaredDependencies: npm.manifest.dependencies ?? {},
        declaredOptionalDependencies: npm.manifest.optionalDependencies ?? {}
    });
    return release.artifact;
}

export async function analyzeProduct(key, release, temp, output, record) {
    const name = packages[key];
    const { npm } = release;
    const chart = productDefinitions[key];
    const title = key === 'core' ? 'Highcharts' : (chart?.name.replaceAll(' ', '-') ?? zipNames[key]);
    record.version = npm.version;
    let npmDetails = { notes: ['Packed files and declared peers verified. Bundled composition is partial.'] };
    let zip, zipUrl;
    try {
        if (!chart) {
            npmDetails = Object.hasOwn(zipNames, key) ?
                analyzeGridDashboardsNpm({ name, version: npm.version, npm }) :
                analyzeReact({ name, version: npm.version, npm });
        }
        if (!title) {
            return;
        }

        zipUrl = `https://code.highcharts.com/zips/${title}-${npm.version}.zip`;
        const zipPath = join(temp, key + '.zip');
        await download(zipUrl, zipPath);
        if (chart) {
            const options = key === 'core' ? { coreBundle: { files: npm.files } } : {};
            zip = await readZip(zipPath, key, options);
            assert.equal(zip.entrySha256, new Map(npm.files).get(chart.entry), 'Chart entry mismatch between ZIP and npm');
        } else {
            const evidence = await analyzeGridDashboards({ name, version: npm.version, npm, zipPath, npmDetails });
            zip = evidence.zip;
        }
        assert.equal(zip.version, npm.version, 'Published ZIP version mismatch');
        if (zip.bundleEvidence) {
            npmDetails = { ...npmDetails, ...zip.bundleEvidence.npm };
        }
    } finally {
        record.artifacts.push(await writeNpm(output, name, release, npmDetails));
    }
    if (chart) {
        record.matchedEntry = { npm: chart.entry, zip: 'code/' + chart.entry, sha256: zip.entrySha256 };
    }
    const { version, sha256: digest, bundleEvidence, ...details } = zip;
    record.artifacts.push(await writeArtifact(output, key + '-zip', chart?.name ?? title.replaceAll('-', ' '),
        { version, sha256: digest }, details, { channel: 'zip', url: zipUrl }));
    if (bundleEvidence) {
        record.bundleEvidence = bundleEvidence.summary;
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
    const index = { source: 'published', products: {} };
    const releases = new Map();
    try {
        for (const key of selected) {
            const name = packages[key];
            const record = { name, artifacts: [] };
            index.products[key] = record;
            try {
                if (!releases.has(name)) {
                    let paths = [];
                    if (Object.hasOwn(zipNames, key)) {
                        paths = gridDashboardsEntryPaths(name);
                    } else if (!productDefinitions[key]) {
                        paths = reactEntryPaths(name);
                    }
                    releases.set(name, readRelease(name, version, temp, paths));
                }
                await analyzeProduct(key, await releases.get(name), temp, output, record);
            } catch (error) {
                record.error = error.message;
                console.error(`${key}: ${error.message}`);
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
