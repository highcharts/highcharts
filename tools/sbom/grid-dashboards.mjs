/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { JSDOM, VirtualConsole } from 'jsdom';
import scriptsMinify from '../libs/scripts-minify.js';
import { attributeBundle, bundleInventory } from './core-bundle.mjs';
import { inspectZip } from './zip-archive.mjs';

function inventoryNotes(replayBundle) {
    return [
        'Inventory covers first-party ESM files and source-bundle module annotations where present.',
        'Matching minifier source maps identify their input. ' + (replayBundle ?
            'Copied third-party code requires further evidence.' :
            'The retained per-module minified output and copied third-party code require further evidence.')
    ];
}

const products = {
    '@highcharts/dashboards': {
        title: 'Highcharts Dashboards',
        module: 'dashboards/dashboards',
        legacyModuleTagOptional: true,
        entries: ['dashboards', 'modules/layout', 'modules/math-modifier'],
        digests: { '4.2.3': 'b6478a2f5ce7df63ae9b912c40b518484095e51786374fff12457c1261dc43c8' }
    },
    '@highcharts/grid-lite': {
        title: 'Highcharts Grid(?: Lite)?',
        module: 'grid/grid-lite',
        entries: ['grid-lite'],
        replayBundle: true,
        digests: { '3.2.0': '4f3928d871dbf8aa00d921b4b86c9c80ff6d2cced215440ebf0a25d5ce5787a1' }
    },
    '@highcharts/grid-pro': {
        title: 'Highcharts Grid Pro',
        module: 'grid/grid-pro',
        entries: ['grid-pro'],
        replayBundle: true,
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

export function gridDashboardsEntryPaths(name) {
    const { entries } = products[name];
    return [entries[0] + '.js', ...entries.flatMap(bundleSourcePaths)];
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

function recordGridReplay(details, { components }, summary, location) {
    details.components.push(...components);
    details.dependencies = [{ ref: 'product', dependsOn: details.components.map(component => component['bom-ref']) }];
    details.bundleEvidence = { ...summary, swcVersion: scriptsMinify.swcVersion };
    details.notes.push(`Verified SWC attribution covers ${location}. Other entries and unattributed bytes remain partial.`);
}

async function addGridNpmReplay(details, npm, version, replayPaths) {
    const digests = new Map(npm.files);
    const [entry] = replayPaths;
    let evidence;
    try {
        const [bundle, source, map] = replayPaths.map(path => {
            const input = npm.entryText.get(path);
            assert(input !== undefined && digests.has(path), `Missing ${path}`);
            const bytes = Buffer.from(input);
            assert.equal(createHash('sha256').update(bytes).digest('hex'), digests.get(path),
                `Bytes do not match the archived digest for ${path}`);
            return bytes;
        });
        evidence = await attributeBundle({
            entry, source, bundle, map, files: npm.files, version, sourceRoot: './code/grid/'
        });
        assert(evidence.summary.modules.length, `No packed module has a verified generated span in ${entry}`);
    } catch (error) {
        details.notes.push(`Module attribution unavailable for ${entry}. ${error.message}`);
        return;
    }
    recordGridReplay(details, evidence.npm, evidence.summary, entry);
}

function addGridZipReplay(zip, npmDetails, matchingCode, replayPaths) {
    const [entry] = replayPaths;
    const location = 'code/' + entry;
    const missing = replayPaths.find(path => !matchingCode.has(path));
    const unavailable = `Module attribution unavailable for ${location}.`;
    if (missing) {
        zip.notes.push(`${unavailable} Missing or unmatched code/${missing}`);
        return;
    }
    const { bundleEvidence } = npmDetails;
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
    recordGridReplay(zip, bundleInventory(modules, zip.version, location), {
        ...bundleEvidence, modules, attributedBytes, unattributedBytes: bundleEvidence.bundleBytes - attributedBytes
    }, location);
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
        notes: inventoryNotes(product.replayBundle)
    };
    if (product.replayBundle) {
        const [entry] = product.entries;
        await addGridNpmReplay(details, npm, version, [entry + '.js', ...bundleSourcePaths(entry)]);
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
            ...(product.replayBundle ? inventoryNotes(true) : npmDetails.notes),
            'Example script evidence covers static script elements in shipped HTML. External scripts were not downloaded or inventoried.'
        ]
    };
    if (product.replayBundle) {
        addGridZipReplay(zip, npmDetails, matchingCode, [entry + '.js', ...bundleSourcePaths(entry)]);
    }
    return { npmDetails, zip };
}
