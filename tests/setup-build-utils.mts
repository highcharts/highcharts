import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import cache from '../tools/gulptasks/lib/scripts-cache.js';

function getStat(path: string): ReturnType<typeof statSync> | undefined {
    try {
        return statSync(path);
    } catch {
        return;
    }
}

function getNewestMTime(path: string): number {
    const stats = getStat(path);

    if (!stats) {
        return Number.NEGATIVE_INFINITY;
    }

    if (!stats.isDirectory()) {
        return Number(stats.mtimeMs);
    }

    let entries: string[];

    try {
        entries = readdirSync(path);
    } catch {
        return Number.POSITIVE_INFINITY;
    }

    let newestMTime = Number(stats.mtimeMs);

    for (const entry of entries) {
        const entryPath = join(path, entry);
        const entryMTime = getNewestMTime(entryPath);

        if (!Number.isFinite(entryMTime)) {
            return Number.POSITIVE_INFINITY;
        }

        if (entryMTime > newestMTime) {
            newestMTime = entryMTime;
        }
    }

    return newestMTime;
}

export function shouldBuild(
    root: string,
    product: string,
    check: string,
    inputs: readonly string[]
): boolean {
    const outputStats = getStat(check);
    if (!outputStats) {
        return true;
    }

    if (!cache.hasMatchingBuildInputs(
        cache.readBuildCache(root, product),
        cache.getBuildInputs(root, product)
    )) {
        return true;
    }

    const outputMTime = Number(outputStats.mtimeMs);
    let hasExistingInput = false;

    for (const input of inputs) {
        if (!existsSync(input)) {
            continue;
        }

        hasExistingInput = true;

        const inputMTime = getNewestMTime(input);

        if (!Number.isFinite(inputMTime) || inputMTime > outputMTime) {
            return true;
        }
    }

    if (!hasExistingInput) {
        return true;
    }

    return false;
}
