/*
 * Copyright (C) Highsoft AS
 */

import { createHash } from 'node:crypto';

const chartEntryPoints = new Map([
    ['@highcharts/react', ['index.js', 'Highcharts.js', 'Stock.js', 'Maps.js', 'Gantt.js']],
    ['highcharts-react-official', ['dist/highcharts-react.js', 'dist/highcharts-react.min.js']]
]);
// Every regular file in each archive matches the corresponding tracked file.
const matchingChartTrees = new Map([
    ['734dc2bb901165c7020a576ec08dd62a5a7245f7a44c3d05c4c30910b1ccde37',
        '54ae3a22b59fe962c43e6cc727a1e5cc85f05462'],
    ['f710d66f79d68d649f106e78043fe0f1530e6a51337508d4cd5b5c088ebe414f',
        '35e842bf700deee1be359c9e782d91c24c1a9d93']
]);
const sharedWorkspace = '@highcharts/grid-shared-react';
const sharedPath = 'packages/grid-shared-react';
const gridRevision = 'af55f916a5084d776ad45eef9af57b08964bbd6a';

// A clean v3.3.0 Git archive built with pnpm 10.27.0 and the frozen lockfile.
// Rollup's rendered modules include ../grid-shared-react/dist/index.js for
// each JS output. Bind that observation to the actual published member hashes.
const gridRebuilds = new Map([
    ['@highcharts/grid-lite-react', [
        '6b06ab6304295593dc530cf7540babc92069cd49e83067dc4be02d534edfde08',
        '4268d6d07a6ee7de194e38ca28ab3019a40cbe6fe1ba40b5d04eabe1a76b832d'
    ]],
    ['@highcharts/grid-pro-react', [
        '4027538229f76bf097001147d74d7baab248c8494febfa2ae2ebc8cf4f9e8f4a',
        'b4c119918fd4476cbd82490b376708cacb78efae0306a5d172627eb520f10058'
    ]]
]);

export function reactEntryPaths(name) {
    const entryPoints = chartEntryPoints.get(name) ?? [];
    return entryPoints.flatMap(path => [path, `${path}.map`]);
}

function analyzeGrid(name, version, files) {
    const components = [];
    const dependencies = [];
    const notes = [
        'The original producer revision and complete bundle composition are unresolved.'
    ];
    const [bundleHash, declarationsHash] = gridRebuilds.get(name);
    const bundle = 'dist/index.js';
    const declarations = 'dist/index.d.ts';
    if (version !== '3.3.0' || files.get(bundle) !== bundleHash ||
        files.get(declarations) !== declarationsHash) {
        notes.push('The published files did not match the workspace rebuild evidence in this tool.');
        return { components, dependencies, notes };
    }

    const ref = `embedded:${sharedWorkspace}`;
    components.push({
        type: 'library',
        'bom-ref': ref,
        name: sharedWorkspace,
        supplier: { name: 'Highsoft AS' },
        externalReferences: [{
            type: 'vcs',
            url: `https://github.com/highcharts/grid-react/tree/${gridRevision}/${sharedPath}`,
            comment: 'Source used for the byte-matching rebuild.'
        }],
        evidence: { occurrences: [{ location: bundle }] }
    });
    dependencies.push({ ref: 'product', dependsOn: [ref] });
    notes.push('The Rollup rebuild matched the shipped JavaScript and declarations byte for byte.');
    return {
        components, dependencies, notes,
        rebuild: {
            sourceRevision: gridRevision,
            sourcePath: sharedPath,
            packageManager: 'pnpm@10.27.0',
            lockfileSha256: '90240920b6f919b96f5da294e286ce8df84ba917c2fc54223083716a7d016632',
            matchedFiles: [[bundle, bundleHash], [declarations, declarationsHash]],
            renderedModule: '../grid-shared-react/dist/index.js'
        }
    };
}

function readEntryPoint(path, files, entryText) {
    const entry = { path };
    const mapPath = `${path}.map`;
    if (!files.has(mapPath)) {
        return entry;
    }
    entry.sourceMap = { path: mapPath };
    try {
        const map = JSON.parse(entryText.get(mapPath));
        if (map?.version === 3 && map.file === path.split('/').at(-1) &&
            Array.isArray(map.sources) && map.sources.every(source => typeof source === 'string')) {
            entry.sourceMap.declaredSources = map.sources;
        }
    } catch {
        // The member digest remains part of the archived file inventory.
    }
    return entry;
}

export function analyzeReact({ name, version, npm }) {
    const files = new Map(npm.files);
    if (gridRebuilds.has(name)) {
        return analyzeGrid(name, version, files);
    }

    const legacy = name === 'highcharts-react-official';
    const entryPoints = chartEntryPoints.get(name)
        .filter(path => files.has(path))
        .map(path => readEntryPoint(path, files, npm.entryText));
    const notes = [
        'Source map paths are declarations from shipped files. The original producer revision, compiler version, and complete bundle composition are unresolved.'
    ];
    const result = { components: [], dependencies: [], notes, entryPoints };
    const matchingRevision = matchingChartTrees.get(npm.sha256);
    if (matchingRevision) {
        result.matchingSourceTree = {
            repository: 'https://github.com/highcharts/highcharts-react',
            revision: matchingRevision,
            matchedFiles: files.size
        };
        notes.push('Every npm member matches the corresponding tracked file in the recorded Git tree.');
    }
    if (legacy) {
        return result;
    }

    const helperHash = '5f3d25ed16b5d256d7e9107911354d5eb15be5f9e8550a11929374f27a0558eb';
    const helperOccurrences = entryPoints.map(({ path }) => path).filter(path => {
        const helper = npm.entryText.get(path)?.match(/^var __rest = \(this && this\.__rest\) \|\| function \(s, e\) \{[^]*?^\};$/m)?.[0];
        return helper && createHash('sha256').update(helper).digest('hex') === helperHash;
    });
    return {
        ...result,
        auxiliaryScripts: [...files.keys()].filter(path => /^scripts\/.*\.[cm]?js$/u.test(path)),
        embeddedCode: helperOccurrences.length ? [{
            name: '__rest',
            description: 'Inline TypeScript object-rest helper observed in the shipped JavaScript.',
            sha256: helperHash,
            occurrences: helperOccurrences
        }] : []
    };
}
