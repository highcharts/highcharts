/*
 * Copyright (C) Highsoft AS
 */

import { inspectZip } from './zip-archive.mjs';

// Supplier tarball and source-map evidence is documented in .github/workflows/nightly.md.
import vendor from './core-zip-vendor.json' with { type: 'json' };

export const productDefinitions = {
    core: {
        name: 'Highcharts Core', banners: ['Highcharts JS'], entry: 'highcharts.js'
    },
    stock: {
        name: 'Highcharts Stock', banners: ['Highcharts Stock', 'Highchart Stock', 'Highstock JS'], entry: 'highstock.js'
    },
    maps: {
        name: 'Highcharts Maps', banners: ['Highcharts Maps', 'Highmaps JS'], entry: 'highmaps.js', includesCore: true
    },
    gantt: {
        name: 'Highcharts Gantt', banners: ['Highcharts Gantt JS'], entry: 'highcharts-gantt.js', includesCore: true
    }
};

function assertProductEntries(product, names, directories) {
    for (const other of Object.values(productDefinitions)) {
        if (other === product || (product.includesCore && other === productDefinitions.core)) {
            continue;
        }
        const entry = `code/${other.entry}`;
        const sourceEntry = entry.replace(/\.js$/u, '.src.js');
        if ([entry, sourceEntry].some(path => names.has(path) || directories.has(path))) {
            throw new Error(`Expected a ${product.name} ZIP. Found another product entry point.`);
        }
    }
}

function versionFrom(member, product, mainEntry) {
    const banner = member?.subarray(0, 1024).toString('utf8') ?? '';
    const header = /^\s*[!;]?\/\*[\s\S]*?\*\//u.exec(banner)?.[0] ?? '';
    const [, label, version] =
        /^\s*\* (?:@license )?([A-Za-z ]+) v(\d+\.\d+\.\d+[\w.+-]*)(?=\s|$)/mu.exec(header) ?? [];
    if (!product.banners.includes(label)) {
        throw new Error(`Cannot determine the ${product.name} ZIP version from ${mainEntry}.`);
    }
    return version;
}

function inventoryVendors(digests) {
    const locations = new Map();
    const shipped = new Set();
    const notes = [];

    for (const [location, evidence] of Object.entries(vendor.files)) {
        const observed = digests.get(location);
        if (!observed) {
            notes.push(`${location} is missing. Expected SHA-256 ${evidence.sha256}.`);
            continue;
        }
        if (observed !== evidence.sha256) {
            notes.push(`${location} SHA-256 differs from the supplier evidence. ` +
                `Expected ${evidence.sha256}, observed ${observed}.`);
            continue;
        }
        const id = evidence.package;
        shipped.add(id);
        for (const contained of [id, ...vendor.packages[id].embedded]) {
            const occurrences = locations.get(contained) ?? [];
            occurrences.push({ location });
            locations.set(contained, occurrences);
        }
    }

    const ref = id => `pkg:npm/${id}`;
    const components = [];
    const dependencies = shipped.size ?
        [{ ref: 'product', dependsOn: [...shipped].map(ref) }] : [];
    for (const [id, occurrences] of locations) {
        const [name, version] = id.split('@');
        const pkg = vendor.packages[id];
        const purl = ref(id);
        components.push({
            type: 'library',
            'bom-ref': purl,
            name,
            version,
            purl,
            licenses: [pkg.license.startsWith('(') ?
                { expression: pkg.license } : { license: { id: pkg.license } }],
            externalReferences: [{
                type: 'distribution',
                url: `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`,
                hashes: [{ alg: 'SHA-512', content: pkg.sha512 }]
            }],
            evidence: { occurrences }
        });
        if (pkg.dependencies) {
            dependencies.push({
                ref: purl,
                dependsOn: pkg.dependencies.filter(id => locations.has(id)).map(ref)
            });
        }
    }
    notes.push(
        'Supplier composition evidence covers the matched PDF vendor files. ' +
        'First-party bundles, executable examples, and generated or copied supplier code require further inventory.'
    );
    return { components, dependencies, notes };
}

export async function readZip(filePath, productId = 'core') {
    if (!Object.hasOwn(productDefinitions, productId)) {
        throw new Error(`Unknown chart product ${productId}.`);
    }
    const product = productDefinitions[productId];
    const mainEntry = `code/${product.entry}`;
    const { sha256, files, members, names, directories } = await inspectZip(filePath, {
        include: path => path === mainEntry || Object.hasOwn(vendor.files, path),
        read: path => path === mainEntry
    });
    assertProductEntries(product, names, directories);
    const digests = new Map(files);
    return {
        sha256,
        version: versionFrom(members.get(mainEntry), product, mainEntry),
        entrySha256: digests.get(mainEntry),
        ...inventoryVendors(digests)
    };
}
