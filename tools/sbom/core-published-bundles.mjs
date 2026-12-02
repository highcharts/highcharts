/*
 * Copyright (C) Highsoft AS
 */

import scriptsMinify from '../libs/scripts-minify.js';
import { attributeBundle, bundleInventory } from './core-bundle.mjs';
import { webpackRuntimeInventory, webpackRuntimeRegions } from './core-webpack-runtime.mjs';

const codePrefix = 'code/';
const bundleFile = /^code\/(?!lib\/|(?:es5\/)?es-modules\/).+\.js(?:\.map)?$/u;

export function publishedCoreBundleMember(path) {
    return bundleFile.test(path);
}

function mergeOccurrences(destination, { components }) {
    for (const component of components) {
        const ref = component['bom-ref'];
        const existing = destination.get(ref);
        if (existing) {
            existing.evidence.occurrences.push(...component.evidence.occurrences);
        } else {
            destination.set(ref, component);
        }
    }
}

function inventory(components) {
    return {
        components: [...components.values()],
        dependencies: components.size ? [{ ref: 'product', dependsOn: [...components.keys()] }] : []
    };
}

/**
 * Replay the published ZIP's chart bundles. npm only inherits evidence for
 * byte-identical bundle inputs and packed module files from the same paths.
 */
export async function analyzePublishedCoreBundles({ zip, npmFiles, version, compilerHelperRanges }) {
    const zipFiles = new Map(zip.files.filter(([path]) => path.startsWith(codePrefix))
        .map(([path, digest]) => [path.slice(codePrefix.length), digest]));
    const npmDigests = new Map(npmFiles);
    const candidates = [...zipFiles.keys()]
        .filter(path => path.endsWith('.js.map') && publishedCoreBundleMember(codePrefix + path))
        .map(path => path.slice(0, -'.map'.length))
        .sort();
    const zipComponents = new Map();
    const npmComponents = new Map();
    const entries = [];
    const unavailable = [];
    const zipRuntime = [];
    const npmRuntime = [];
    const minifiedCompilerHelpers = [];

    for (const entry of candidates) {
        const sourcePath = entry.slice(0, -'.js'.length) + '.src.js';
        const mapPath = entry + '.map';
        const get = path => zip.members.get(codePrefix + path);
        const source = get(sourcePath);
        const bundle = get(entry);
        const map = get(mapPath);
        const sourceRegions = source && version === '13.1.1' ? webpackRuntimeRegions(source) : [];
        if (sourceRegions.length) {
            const helpers = sourceRegions.map(({ name }) => ({ name }));
            zipRuntime.push({ path: codePrefix + sourcePath, helpers });
            if (npmDigests.has(sourcePath) && npmDigests.get(sourcePath) === zipFiles.get(sourcePath)) {
                npmRuntime.push({ path: sourcePath, helpers });
            }
        }
        if (!source || !bundle || !map) {
            unavailable.push({ entry, reason: 'Missing ZIP bundle, source or source map.' });
            continue;
        }
        let evidence;
        try {
            evidence = await attributeBundle({
                entry, source, bundle, map, files: zipFiles, version, sourceRegions,
                sourceByteRanges: compilerHelperRanges?.get(codePrefix + sourcePath)
            });
        } catch (error) {
            unavailable.push({ entry, reason: error.message });
            continue;
        }
        mergeOccurrences(zipComponents, evidence.zip);
        if (evidence.sourceByteRanges?.length) {
            minifiedCompilerHelpers.push({ path: codePrefix + entry, helpers: evidence.sourceByteRanges });
        }
        const runtime = evidence.sourceRegions?.filter(({ attributedBytes }) => attributedBytes > 0);
        if (runtime?.length) {
            zipRuntime.push({ path: codePrefix + entry, helpers: runtime });
        }

        let npm = null;
        const { entrySha256, sourceSha256, mapSha256, bundleBytes, modules } = evidence.summary;
        if (npmDigests.get(entry) === entrySha256 && npmDigests.get(sourcePath) === sourceSha256 &&
            (!npmDigests.has(mapPath) || npmDigests.get(mapPath) === mapSha256)) {
            const matching = modules.filter(({ path, packedSha256 }) => npmDigests.get(path) === packedSha256);
            const attributedBytes = matching.reduce((sum, module) => sum + module.attributedBytes, 0);
            npm = { attributedBytes, unattributedBytes: bundleBytes - attributedBytes, moduleCount: matching.length };
            mergeOccurrences(npmComponents, bundleInventory(matching, version, entry));
            if (runtime?.length) {
                npmRuntime.push({ path: entry, helpers: runtime });
            }
        }
        entries.push({ entry, ...evidence.summary, npm });
    }

    mergeOccurrences(zipComponents, webpackRuntimeInventory(zipRuntime));
    mergeOccurrences(npmComponents, webpackRuntimeInventory(npmRuntime));
    return {
        zip: inventory(zipComponents),
        npm: inventory(npmComponents),
        webpackRuntime: { zip: zipRuntime, npm: npmRuntime },
        minifiedCompilerHelpers,
        summary: {
            swcVersion: scriptsMinify.swcVersion,
            candidates: candidates.length,
            replayed: entries.length,
            mappedZipEntries: entries.filter(({ modules }) => modules.length).length,
            matchingNpmEntries: entries.filter(({ npm }) => npm).length,
            mappedNpmEntries: entries.filter(({ npm }) => npm?.moduleCount).length,
            entries,
            unavailable
        }
    };
}
