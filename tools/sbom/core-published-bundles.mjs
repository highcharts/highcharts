/*
 * Copyright (C) Highsoft AS
 */

import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import scriptsMinify from '../libs/scripts-minify.js';
import { attributeBundle, bundleInventory } from './core-bundle.mjs';
import { webpackRuntimeInventory, webpackRuntimeRegions } from './core-webpack-runtime.mjs';

const releaseMaps = createRequire(import.meta.url)('./core-npm-maps.json');
const codePrefix = 'code/';
const bundleFile = /^code\/(?!lib\/|(?:es5\/)?es-modules\/).+\.js(?:\.map)?$/u;

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

function sourceEntry(entry) {
    return entry.replace(/\.js$/u, '.src.js');
}

export const additionalCoreNpmPaths = Object.keys(releaseMaps).flatMap(entry => [entry, sourceEntry(entry)]);

export function publishedCoreBundleMember(path) {
    return bundleFile.test(path);
}

function inspectSourceRuntime(source, version) {
    const regions = source && version === '13.1.1' ? webpackRuntimeRegions(source) : [];
    return { regions, helpers: regions.map(({ name }) => ({ name })) };
}

async function replayBundle(options, unavailable) {
    try {
        const evidence = await attributeBundle(options);
        const runtime = evidence.sourceRegions?.filter(({ attributedBytes }) => attributedBytes > 0);
        return { evidence, runtime };
    } catch (error) {
        unavailable.push({ entry: options.entry, reason: error.message });
        return {};
    }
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

export async function analyzeAdditionalCoreNpmBundles(npm, pins = releaseMaps) {
    const files = new Map(npm.files);
    const { version } = npm;
    const inventories = [];
    const entries = [];
    const unavailable = [];
    const webpackRuntime = [];
    for (const [entry, expectedMapSha256] of Object.entries(pins)) {
        const sourcePath = sourceEntry(entry);
        const source = npm.entryText?.get(sourcePath);
        const bundle = npm.entryText?.get(entry);
        if (typeof source === 'undefined' || typeof bundle === 'undefined') {
            unavailable.push({ entry, reason: 'Missing packed entry or source.' });
            continue;
        }
        if (sha256(source) !== files.get(sourcePath) || sha256(bundle) !== files.get(entry)) {
            unavailable.push({ entry, reason: 'Decoded bundle or source differs from the packed bytes.' });
            continue;
        }
        const { regions: sourceRegions, helpers } = inspectSourceRuntime(source, version);
        if (helpers.length) {
            webpackRuntime.push({ path: sourcePath, helpers });
        }
        const { evidence, runtime } = await replayBundle({
            entry, source, bundle, expectedMapSha256, files, version, sourceRegions
        }, unavailable);
        if (!evidence) {
            continue;
        }
        inventories.push(evidence.npm);
        entries.push({ entry, ...evidence.summary });
        if (runtime?.length) {
            webpackRuntime.push({ path: entry, helpers: runtime });
        }
    }
    if (webpackRuntime.length) {
        inventories.push(webpackRuntimeInventory(webpackRuntime));
    }
    return { inventories, summary: { entries, unavailable, ...(webpackRuntime.length && { webpackRuntime }) } };
}

/**
 * Replay the published ZIP's chart bundles. npm only inherits evidence for
 * byte-identical bundle inputs and packed module files from the same paths.
 * @param {object} input Archive evidence.
 * @param {object} input.zip ZIP member bytes and file digests.
 * @param {Iterable} input.npmFiles npm file digests.
 * @param {string} input.version Release version.
 * @param {Map} [input.compilerHelperRanges] Verified source ranges for compiler helpers.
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

    function get(path) {
        return zip.members.get(codePrefix + path);
    }

    for (const entry of candidates) {
        const sourcePath = sourceEntry(entry);
        const mapPath = entry + '.map';
        const source = get(sourcePath);
        const bundle = get(entry);
        const map = get(mapPath);
        const { regions: sourceRegions, helpers } = inspectSourceRuntime(source, version);
        if (helpers.length) {
            zipRuntime.push({ path: codePrefix + sourcePath, helpers });
            if (npmDigests.has(sourcePath) && npmDigests.get(sourcePath) === zipFiles.get(sourcePath)) {
                npmRuntime.push({ path: sourcePath, helpers });
            }
        }
        if (!source || !bundle || !map) {
            unavailable.push({ entry, reason: 'Missing ZIP bundle, source or source map.' });
            continue;
        }
        const { evidence, runtime } = await replayBundle({
            entry, source, bundle, map, files: zipFiles, version, sourceRegions, sourceByteRanges: compilerHelperRanges?.get(codePrefix + sourcePath)
        }, unavailable);
        if (!evidence) {
            continue;
        }
        mergeOccurrences(zipComponents, evidence.zip);
        if (evidence.sourceByteRanges?.length) {
            minifiedCompilerHelpers.push({ path: codePrefix + entry, helpers: evidence.sourceByteRanges });
        }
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
