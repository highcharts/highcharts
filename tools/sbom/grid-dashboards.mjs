/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { JSDOM, VirtualConsole } from 'jsdom';
import scriptsMinify from '../libs/scripts-minify.js';
import { attributeBundle, bundleInventory } from './core-bundle.mjs';
import { inspectZip } from './zip-archive.mjs';

const inventoryNotes = [
    'Inventory covers first-party ESM files and source-bundle module annotations where present.',
    'Matching minifier source maps identify their input. Copied third-party code requires further evidence.'
];

const products = {
    '@highcharts/dashboards': {
        title: 'Highcharts Dashboards',
        module: 'dashboards/dashboards',
        legacyModuleTagOptional: true,
        entries: ['dashboards', 'modules/layout', 'modules/math-modifier'],
        additionalReplayEntries: ['modules/layout'],
        sourceRoot: './code/dashboards/',
        digests: { '4.2.3': 'b6478a2f5ce7df63ae9b912c40b518484095e51786374fff12457c1261dc43c8' }
    },
    '@highcharts/grid-lite': {
        title: 'Highcharts Grid(?: Lite)?',
        module: 'grid/grid-lite',
        entries: ['grid-lite'],
        sourceRoot: './code/grid/',
        digests: { '3.2.0': '4f3928d871dbf8aa00d921b4b86c9c80ff6d2cced215440ebf0a25d5ce5787a1' }
    },
    '@highcharts/grid-pro': {
        title: 'Highcharts Grid Pro',
        module: 'grid/grid-pro',
        entries: ['grid-pro'],
        sourceRoot: './code/grid/',
        digests: { '3.2.0': 'ce8f07d56eb87180330b1821207c3cf6a96a17678195e3658601417b5c8579d0' }
    }
};

const sourceGroups = {
    Accessibility: 'Highcharts accessibility modules',
    Core: 'Highcharts Core modules',
    Dashboards: 'Highcharts Dashboards modules',
    Data: 'Highcharts data modules',
    Grid: 'Highcharts Grid modules',
    Shared: 'Highcharts shared modules'
};
const moduleMarker = /^;\/\/ \.\/code\/(?:dashboards|grid)\/(es-modules\/[\w/.-]+\.js)$/gmu;

function bundleSourcePaths(entry) {
    return [entry + '.src.js', entry + '.js.map'];
}

function replayBundles({ entries: [main], additionalReplayEntries = [] }) {
    return [main, ...additionalReplayEntries].map(stem => {
        const entry = stem + '.js';
        return { entry, inputs: [entry, ...bundleSourcePaths(stem)], isMain: stem === main };
    });
}

export function gridDashboardsEntryPaths(name) {
    const product = products[name];
    const [main, ...additional] = replayBundles(product).map(bundle => bundle.entry);
    return [main, ...product.entries.flatMap(bundleSourcePaths), ...additional];
}

function verifyEntry({ title, module, legacyModuleTagOptional, entries, digests }, version, npm) {
    const entry = entries[0] + '.js';
    assert.equal(npm.manifest.main?.replace(/^\.\//u, ''), entry, 'Unexpected npm release entry point');
    const text = npm.entryText.get(entry)?.slice(0, 1024) ?? '';
    const banner = /^\s*[!;]?\/\*[\s\S]*?\*\//u.exec(text)?.[0] ?? '';
    const bannerVersion = new RegExp(`^ \\* (?:@license )?${title} v(\\S+)`, 'mu').exec(banner)?.[1];
    assert.equal(bannerVersion, version, `Unexpected ${entry} release banner version`);
    const moduleTags = [...banner.matchAll(/^\s*\* @module\b([^\r\n]*)/gmu)];
    if (moduleTags.length || !legacyModuleTagOptional || Object.hasOwn(digests, version)) {
        assert(moduleTags.length === 1 && moduleTags[0][1].trim() === module,
            `Unexpected ${entry} release banner module`);
    }
}

function compareCode(npm, zip, entry) {
    const zipFiles = new Map(zip.files);
    const npmFiles = new Map(npm.files);
    assert(npmFiles.has(entry), `Missing npm entry point ${entry}`);
    assert.equal(zipFiles.get(`code/${entry}`), npmFiles.get(entry),
        `ZIP entry differs from npm: code/${entry}`);

    const matchingCode = new Set();
    const zipOnlyCode = [];
    const changedCode = [];
    for (const [path, digest] of zip.files) {
        if (!path.startsWith('code/')) {
            continue;
        }
        const npmPath = path.slice('code/'.length);
        if (npmFiles.get(npmPath) === digest) {
            matchingCode.add(npmPath);
        } else if (npmFiles.has(npmPath)) {
            changedCode.push(path);
        } else {
            zipOnlyCode.push(path);
        }
    }
    const npmOnlyFiles = npm.files.filter(([path]) => !zipFiles.has(`code/${path}`))
        .map(([path]) => path);
    return { matchingCode, zipOnlyCode, changedCode, npmOnlyFiles };
}

function sourceMapMatches(mapText, source) {
    if (!mapText) {
        return false;
    }
    try {
        const map = JSON.parse(mapText);
        // scripts-compile replaces every .src.js suffix in the emitted map.
        const releasedMapSource = source.replace(/\.src\.js\b/gu, '.js');
        return map.version === 3 && typeof map.mappings === 'string' && !!map.mappings &&
            Array.isArray(map.sources) && map.sources.length === 1 && typeof map.sources[0] === 'string' &&
            Array.isArray(map.sourcesContent) && map.sourcesContent.length === 1 &&
            [source, releasedMapSource].includes(map.sourcesContent[0]);
    } catch {
        return false;
    }
}

function inventoryCode(product, npm, files, prefix) {
    const occurrencesByGroup = new Map();
    const bundles = [];
    const externalModules = [];
    for (const [path] of npm.files) {
        const match = /^es-modules\/([^/]+)\/.+\.js$/u.exec(path);
        const group = match?.[1];
        if (files.has(path) && Object.hasOwn(sourceGroups, group)) {
            if (!occurrencesByGroup.has(group)) {
                occurrencesByGroup.set(group, new Set());
            }
            occurrencesByGroup.get(group).add(path);
        }
    }
    for (const entry of product.entries) {
        const path = entry + '.src.js';
        const source = files.has(path) ? npm.entryText.get(path) : undefined;
        if (!source) {
            continue;
        }
        const modules = [];
        for (const [, module] of source.matchAll(moduleMarker)) {
            const group = module.split('/')[1];
            if (files.has(module) && Object.hasOwn(sourceGroups, group)) {
                modules.push(prefix + module);
                occurrencesByGroup.get(group).add(path);
            }
        }
        if (modules.length) {
            const mapPath = entry + '.js.map';
            const matchingSourceMap = files.has(mapPath) && files.has(entry + '.js') &&
                sourceMapMatches(npm.entryText.get(mapPath), source);
            bundles.push({
                path: prefix + path,
                modules,
                ...(matchingSourceMap && { minifiedSourceMap: prefix + mapPath })
            });
        }
        for (const [, request] of source.matchAll(/^\/\/ EXTERNAL MODULE: external (\{[^\n]+\})$/gmu)) {
            try {
                const { commonjs } = JSON.parse(request);
                if (Array.isArray(commonjs) && commonjs.every(value => typeof value === 'string')) {
                    externalModules.push({ path: prefix + path, request: commonjs });
                }
            } catch {
                // Record only the recognized form of the Webpack external annotation.
            }
        }
    }
    const components = [...occurrencesByGroup].map(([group, paths]) => ({
        type: 'library',
        'bom-ref': `highsoft-source:${group}`,
        name: sourceGroups[group],
        supplier: { name: 'Highsoft AS' },
        description: 'First-party source modules shipped as part of this product release.',
        evidence: { occurrences: [...paths].map(path => ({ location: prefix + path })) }
    }));
    const dependencies = components.length ?
        [{ ref: 'product', dependsOn: components.map(component => component['bom-ref']) }] : [];
    return { components, dependencies, bundles, externalModules };
}

function recordReplay(details, { components }, summary, { entry, isMain }, prefix = '') {
    const byRef = new Map(details.components.map(component => [component['bom-ref'], component]));
    for (const component of components) {
        const ref = component['bom-ref'];
        const existing = byRef.get(ref);
        if (existing) {
            existing.evidence.occurrences.push(...component.evidence.occurrences);
        } else {
            byRef.set(ref, component);
        }
    }
    details.components = [...byRef.values()];
    details.dependencies = [{ ref: 'product', dependsOn: [...byRef.keys()] }];
    const bundleEvidence = { ...summary, swcVersion: scriptsMinify.swcVersion };
    if (isMain) {
        details.bundleEvidence = bundleEvidence;
    } else {
        (details.additionalBundleEvidence ??= {})[entry] = bundleEvidence;
    }
    details.notes.push(`Verified SWC attribution covers ${prefix}${entry}. Other entries and unattributed bytes remain partial.`);
}

async function addNpmReplay(details, npm, version, sourceRoot, replay) {
    const digests = new Map(npm.files);
    const { entry, inputs } = replay;
    let evidence;
    try {
        const [bundle, source, map] = inputs.map(path => {
            const input = npm.entryText.get(path);
            assert(input !== undefined && digests.has(path), `Missing ${path}`);
            const bytes = Buffer.from(input);
            assert.equal(createHash('sha256').update(bytes).digest('hex'), digests.get(path),
                `Bytes do not match the archived digest for ${path}`);
            return bytes;
        });
        evidence = await attributeBundle({
            entry, source, bundle, map, files: npm.files, version, sourceRoot
        });
        assert(evidence.summary.modules.length, `No packed module has a verified generated span in ${entry}`);
    } catch (error) {
        details.notes.push(`Module attribution unavailable for ${entry}. ${error.message}`);
        return;
    }
    recordReplay(details, evidence.npm, evidence.summary, replay);
}

function addZipReplay(zip, npmDetails, matchingCode, replay) {
    const { entry, inputs, isMain } = replay;
    const location = 'code/' + entry;
    const missing = inputs.find(path => !matchingCode.has(path));
    const unavailable = `Module attribution unavailable for ${location}.`;
    if (missing) {
        zip.notes.push(`${unavailable} Missing or unmatched code/${missing}`);
        return;
    }
    const bundleEvidence = isMain ? npmDetails.bundleEvidence : npmDetails.additionalBundleEvidence?.[entry];
    if (!bundleEvidence) {
        zip.notes.push(`${unavailable} The matching npm inputs have no verified replay.`);
        return;
    }

    // The ZIP hashes match all three replay inputs. Include spans only where
    // the ZIP also ships the same packed ESM member used by the npm evidence.
    const modules = bundleEvidence.modules.filter(module => matchingCode.has(module.path));
    if (!modules.length) {
        zip.notes.push(`${unavailable} No module has a matching packed ESM member in the ZIP.`);
        return;
    }
    const attributedBytes = modules.reduce((total, module) => total + module.attributedBytes, 0);
    recordReplay(zip, bundleInventory(modules, zip.version, location), {
        ...bundleEvidence, modules, attributedBytes, unattributedBytes: bundleEvidence.bundleBytes - attributedBytes
    }, replay, 'code/');
}

function exampleScripts(zip) {
    const root = new URL('https://example.invalid/archive/');
    const virtualConsole = new VirtualConsole();
    const scripts = [];
    for (const [path, bytes] of zip.members) {
        const url = new URL(path.split('/').map(encodeURIComponent).join('/'), root);
        // JSDOM parses static HTML without executing scripts or loading resources by default.
        const { window } = new JSDOM(bytes.toString('utf8'), { url, virtualConsole });
        try {
            for (const script of window.document.querySelectorAll('script[src]')) {
                const reference = script.getAttribute('src');
                if (!reference.trim()) {
                    continue;
                }
                let status = 'outside-archive';
                try {
                    const destination = new URL(script.src);
                    if (destination.origin !== root.origin) {
                        status = 'external';
                    } else if (destination.pathname.startsWith(root.pathname) &&
                        zip.names.has(decodeURIComponent(destination.pathname.slice(root.pathname.length)))) {
                        status = 'shipped';
                    }
                } catch {
                    // An invalid URL or encoding cannot resolve to a shipped file.
                }
                scripts.push({ path, reference, status });
            }
        } finally {
            window.close();
        }
    }
    return scripts;
}

export async function analyzeGridDashboardsNpm({ name, version, npm }) {
    const product = products[name];
    assert(product && npm.manifest.name === name && npm.manifest.version === version,
        'Unexpected Grid or Dashboards npm release');
    verifyEntry(product, version, npm);
    const files = new Set(npm.files.map(([path]) => path));
    const details = {
        ...inventoryCode(product, npm, files, ''),
        notes: [...inventoryNotes]
    };
    for (const bundle of replayBundles(product)) {
        await addNpmReplay(details, npm, version, product.sourceRoot, bundle);
    }
    return details;
}

export async function analyzeGridDashboards({
    name, version, npm, zipPath, npmDetails
}) {
    npmDetails ??= await analyzeGridDashboardsNpm({ name, version, npm });
    const product = products[name];
    const [entry] = product.entries;
    const archive = await inspectZip(zipPath, {
        read: path => path.startsWith('examples/') && path.endsWith('.html')
    });
    const expectedDigest = product.digests[version];
    if (expectedDigest) {
        assert.equal(archive.sha256, expectedDigest, `Published ZIP SHA-256 mismatch: ${name}@${version}`);
    }
    const { matchingCode, ...differences } = compareCode(npm, archive, entry + '.js');
    const zip = {
        version,
        sha256: archive.sha256,
        files: archive.files,
        ...inventoryCode(product, npm, matchingCode, 'code/'),
        npmComparison: {
            artifactSha256: npm.sha256,
            matchingCodeFiles: matchingCode.size,
            ...differences
        },
        exampleScripts: exampleScripts(archive),
        notes: [
            ...(expectedDigest ? [] :
                ['The ZIP digest was measured from the downloaded artifact. A pinned release digest is unavailable.']),
            ...inventoryNotes,
            'Example script evidence covers static script elements in shipped HTML. External scripts were not downloaded or inventoried.'
        ]
    };
    for (const bundle of replayBundles(product)) {
        addZipReplay(zip, npmDetails, matchingCode, bundle);
    }
    return { npmDetails, zip };
}
