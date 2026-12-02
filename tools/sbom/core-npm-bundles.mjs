/*
 * Copyright (C) Highsoft AS
 */

import { createHash } from 'node:crypto';
import { attributeBundle } from './core-bundle.mjs';
import { webpackRuntimeInventory, webpackRuntimeRegions } from './core-webpack-runtime.mjs';
import releaseMaps from './core-npm-maps.json' with { type: 'json' };

const sha256 = text => createHash('sha256').update(text).digest('hex');
const sourceEntry = entry => entry.replace(/\.js$/u, '.src.js');

export const additionalCoreNpmPaths = Object.keys(releaseMaps).flatMap(entry => [entry, sourceEntry(entry)]);

export async function analyzeAdditionalCoreNpmBundles(npm, pins = releaseMaps) {
    const files = new Map(npm.files);
    const inventories = [];
    const entries = [];
    const unavailable = [];
    const webpackRuntime = [];
    for (const [entry, expectedMapSha256] of Object.entries(pins)) {
        const source = npm.entryText?.get(sourceEntry(entry));
        const bundle = npm.entryText?.get(entry);
        if (source === undefined || bundle === undefined) {
            unavailable.push({ entry, reason: 'Missing packed entry or source.' });
            continue;
        }
        if (sha256(source) !== files.get(sourceEntry(entry)) || sha256(bundle) !== files.get(entry)) {
            unavailable.push({ entry, reason: 'Decoded bundle or source differs from the packed bytes.' });
            continue;
        }
        const sourceRegions = npm.version === '13.1.1' ? webpackRuntimeRegions(source) : [];
        if (sourceRegions.length) {
            webpackRuntime.push({ path: sourceEntry(entry), helpers: sourceRegions.map(({ name }) => ({ name })) });
        }
        try {
            const evidence = await attributeBundle({
                entry, source, bundle, expectedMapSha256, files, version: npm.version, sourceRegions
            });
            inventories.push(evidence.npm);
            entries.push({ entry, ...evidence.summary });
            const runtime = evidence.sourceRegions?.filter(({ attributedBytes }) => attributedBytes > 0);
            if (runtime?.length) {
                webpackRuntime.push({ path: entry, helpers: runtime });
            }
        } catch (error) {
            unavailable.push({ entry, reason: error.message });
        }
    }
    if (webpackRuntime.length) {
        inventories.push(webpackRuntimeInventory(webpackRuntime));
    }
    return { inventories, summary: { entries, unavailable, ...(webpackRuntime.length && { webpackRuntime }) } };
}
