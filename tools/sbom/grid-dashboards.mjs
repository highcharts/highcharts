/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { inspectZip } from './zip-archive.mjs';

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
        digests: { '3.2.0': '4f3928d871dbf8aa00d921b4b86c9c80ff6d2cced215440ebf0a25d5ce5787a1' }
    },
    '@highcharts/grid-pro': {
        title: 'Highcharts Grid Pro',
        module: 'grid/grid-pro',
        entries: ['grid-pro'],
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

export function gridDashboardsEntryPaths(name) {
    const { entries } = products[name];
    return [entries[0] + '.js', ...entries.flatMap(entry => [entry + '.src.js', entry + '.js.map'])];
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

export function analyzeGridDashboardsNpm({ name, version, npm }) {
    const product = products[name];
    assert(product && npm.manifest.name === name && npm.manifest.version === version,
        'Unexpected Grid or Dashboards npm release');
    verifyEntry(product, version, npm);
    const files = new Set(npm.files.map(([path]) => path));
    return {
        ...inventoryCode(product, npm, files, ''),
        notes: [
            'Inventory covers first-party ESM files and source-bundle module annotations where present.',
            'Matching minifier source maps identify their input. The retained per-module minified output and copied third-party code require further evidence.'
        ]
    };
}

export async function analyzeGridDashboards({
    name, version, npm, zipPath,
    npmDetails = analyzeGridDashboardsNpm({ name, version, npm })
}) {
    const product = products[name];
    const archive = await inspectZip(zipPath, {
        read: path => path.startsWith('examples/') && path.endsWith('.html')
    });
    const expectedDigest = product.digests[version];
    if (expectedDigest) {
        assert.equal(archive.sha256, expectedDigest, `Published ZIP SHA-256 mismatch: ${name}@${version}`);
    }
    const { matchingCode, ...differences } = compareCode(npm, archive, product.entries[0] + '.js');
    return {
        npmDetails,
        zip: {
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
                ...npmDetails.notes,
                'Example script evidence covers static script elements in shipped HTML. External scripts were not downloaded or inventoried.'
            ]
        }
    };
}
