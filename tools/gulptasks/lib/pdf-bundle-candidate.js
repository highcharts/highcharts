'use strict';

const { posix } = require('node:path');
const { valid } = require('semver');

const repositories = new Map([
    ['jspdf', 'parallax/jsPDF'],
    ['svg2pdf.js', 'yWorks/svg2pdf.js']
]);
const commitPattern = /^[a-f\d]{40}$/iu;
const packagePathPattern = /^(?:node_modules\/(?:@[\w.-]+\/)?[\w.-]+\/)+/u;

function isVersion(version) {
    return typeof version === 'string' && /^\d/u.test(version) &&
        version.trim() === version && valid(version) !== null;
}

function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

async function fetchJson(url) {
    const response = await fetch(url, {
        redirect: 'error',
        signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
    }
    return response.json();
}

async function fetchReleaseLock(name, version, previous) {
    const repository = repositories.get(name);
    if (!repository || !isVersion(version)) {
        throw new Error('Expected a supported supplier and exact npm version.');
    }
    const metadata = await fetchJson(`https://registry.npmjs.org/${name}/${encodeURIComponent(version)}`);
    if (metadata?.name !== name || metadata.version !== version) {
        throw new Error('The npm registry response does not match the supplier and version.');
    }
    const sourcePrefix = `https://github.com/${repository}/blob/`;
    const lockFilename = 'package-lock.json';
    let commit = metadata.gitHead;
    if (!Object.hasOwn(metadata, 'gitHead') && previous?.version === version &&
        typeof previous.source === 'string' &&
        previous.source.startsWith(sourcePrefix) &&
        previous.source.endsWith(`/${lockFilename}`)) {
        commit = previous.source.slice(sourcePrefix.length, -lockFilename.length - 1);
    }
    if (typeof commit !== 'string' || !commitPattern.test(commit)) {
        throw new Error('Could not verify a supplier release commit for this version.');
    }

    const raw = `https://raw.githubusercontent.com/${repository}/${commit}`;
    const [release, lock] = await Promise.all([
        fetchJson(`${raw}/package.json`),
        fetchJson(`${raw}/${lockFilename}`)
    ]);
    if (release?.name !== name || release.version !== version ||
        lock?.name !== name || lock.version !== version) {
        throw new Error('The supplier release manifest or lockfile does not match the npm version.');
    }
    const root = lock.packages?.[''];
    if (
        (lock.lockfileVersion === 1 && !isObject(lock.dependencies)) ||
        ([2, 3].includes(lock.lockfileVersion) && (
            !isObject(lock.packages) || !isObject(root) ||
            (Object.hasOwn(root, 'name') && root.name !== name) ||
            (Object.hasOwn(root, 'version') && root.version !== version)
        )) ||
        ![1, 2, 3].includes(lock.lockfileVersion)
    ) {
        throw new Error('The supplier lockfile format or root package could not be verified.');
    }
    return { lock, source: `${sourcePrefix}${commit}/${lockFilename}` };
}

function exactLicense(components, name, version, licenses = new Set()) {
    for (const component of components || []) {
        if (component.purl?.startsWith('pkg:npm/') &&
            component.name === name && component.version === version && component.license) {
            licenses.add(component.license);
        }
        exactLicense(component.components, name, version, licenses);
    }
    return licenses.size === 1 ? licenses.values().next().value : null;
}

function findLockEntry(lock, path) {
    if (lock.lockfileVersion !== 1) {
        return Object.hasOwn(lock.packages, path) ? lock.packages[path] : null;
    }
    let entry = lock;
    for (const name of path.slice('node_modules/'.length).split('/node_modules/')) {
        if (!entry?.dependencies || !Object.hasOwn(entry.dependencies, name)) {
            return null;
        }
        entry = entry.dependencies[name];
    }
    return entry;
}

function isNpmEntry(entry, name) {
    if (!entry || !isVersion(entry.version) || entry.link ||
        (Object.hasOwn(entry, 'name') && entry.name !== name)) {
        return false;
    }
    const tarball = `${name.split('/').at(-1)}-${entry.version}.tgz`;
    return !Object.hasOwn(entry, 'resolved') ||
        entry.resolved === `https://registry.npmjs.org/${name}/-/${tarball}`;
}

function collectPaths(variants, manualReview) {
    const filesByPath = new Map();
    for (const { filename, source, map } of variants) {
        if (!map) {
            manualReview.add(`${filename}: supplier sourcemap missing or unreadable.`);
            continue;
        }
        if (map.version !== 3 || !Array.isArray(map.sources) || !map.sources.length ||
            (map.file && map.file !== posix.basename(source) && map.file !== source) ||
            (Object.hasOwn(map, 'sourceRoot') && typeof map.sourceRoot !== 'string')) {
            manualReview.add(`${filename}: invalid or unsupported supplier sourcemap.`);
            continue;
        }
        for (const entry of map.sources) {
            if (typeof entry !== 'string' || !entry) {
                manualReview.add(`${filename}: invalid supplier sourcemap source.`);
                continue;
            }
            const root = map.sourceRoot || '';
            // Resolve relative package paths against the UMD map in the supplier tarball.
            if ([root, entry].some(value => /^(?:[a-z][\w+.-]*:|\/)|[\\\0]/iu.test(value))) {
                manualReview.add(`${filename}: unsupported sourcemap source ${JSON.stringify(entry)}.`);
                continue;
            }
            const resolved = posix.join(posix.dirname(source), root, entry);
            if (resolved.split('/').includes('node_modules')) {
                const path = resolved.match(packagePathPattern)?.[0].slice(0, -1);
                if (!path || resolved.slice(path.length + 1).split('/').includes('node_modules')) {
                    manualReview.add(`${filename}: could not identify the npm package for ${JSON.stringify(entry)}.`);
                    continue;
                }
                if (!filesByPath.has(path)) {
                    filesByPath.set(path, new Set());
                }
                filesByPath.get(path).add(filename);
            } else if (resolved === '..' || resolved.startsWith('../')) {
                manualReview.add(`${filename}: sourcemap source is outside the supplier package: ${JSON.stringify(entry)}.`);
            }
        }
    }
    return filesByPath;
}

/**
 * Suggest npm components from supplier sourcemaps and an immutable release lock.
 * Sourcemaps do not cover copied, generated, or otherwise unmapped components.
 *
 * @param {string} name
 * Supplier npm package name.
 * @param {object} manifest
 * Installed supplier package manifest.
 * @param {Array<object>} variants
 * Distributed files and their supplier sourcemaps.
 * @param {object} [previous]
 * Prior audited inventory for this supplier.
 * @return {Promise<object>}
 * Candidate components and any evidence gaps.
 */
async function collectCandidate(name, manifest, variants, previous) {
    const manualReview = new Set();
    const paths = collectPaths(variants, manualReview);
    let release;
    try {
        release = await fetchReleaseLock(name, manifest.version, previous);
    } catch (error) {
        manualReview.add(`Supplier release lock unavailable: ${error.message}`);
    }

    const byVersion = new Map();
    for (const [path, filenames] of paths) {
        const packageName = path.split('node_modules/').at(-1);
        const entry = release && findLockEntry(release.lock, path);
        if (!isNpmEntry(entry, packageName)) {
            manualReview.add(`${[...filenames].sort().join(', ')}: could not resolve ${path} in the supplier release lock.`);
            continue;
        }
        const key = `${packageName}@${entry.version}`;
        if (!byVersion.has(key)) {
            byVersion.set(key, {
                name: packageName,
                version: entry.version,
                variants: new Set(),
                licenses: new Set()
            });
        }
        const candidate = byVersion.get(key);
        const license = entry.license || exactLicense(previous?.components, packageName, entry.version);
        if (typeof license === 'string' && license.trim()) {
            candidate.licenses.add(license);
        }
        for (const filename of filenames) {
            candidate.variants.add(filename);
        }
    }
    const packages = [...byVersion.keys()].sort().map(key => {
        const { name: packageName, version, variants: filenames, licenses } = byVersion.get(key);
        const record = { name: packageName, version, variants: [...filenames].sort() };
        if (licenses.size === 1) {
            [record.license] = licenses;
        } else {
            manualReview.add(`Confirm the license for ${key}.`);
        }
        return record;
    });
    return {
        ...(release && { source: release.source }),
        packages,
        manualReview: [...manualReview].sort()
    };
}

module.exports = { collectCandidate };
