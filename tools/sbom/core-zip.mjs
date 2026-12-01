/*
 * Copyright (C) Highsoft AS
 */

import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import { buffer } from 'node:stream/consumers';
import yauzl from 'yauzl';

// Supplier tarball and source-map evidence is documented in .github/workflows/nightly.md.
import vendor from './core-zip-vendor.json' with { type: 'json' };

const MAX_ARCHIVE_SIZE = 128 * 1024 * 1024;
const MAX_MEMBER_SIZE = 16 * 1024 * 1024;
const coreEntry = 'code/highcharts.js';

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

async function readArchive(filePath) {
    const file = await open(filePath, 'r');
    try {
        const stats = await file.stat();
        if (!stats.isFile() || stats.size > MAX_ARCHIVE_SIZE) {
            throw new Error('The Core ZIP must be a regular file of at most 128 MiB.');
        }
        // Parse and hash the same bytes. Bound the read if the file grows.
        const bytes = await buffer(file.createReadStream({
            autoClose: false,
            end: MAX_ARCHIVE_SIZE
        }));
        if (bytes.length !== stats.size) {
            throw new Error('The Core ZIP size changed while reading.');
        }
        return bytes;
    } finally {
        await file.close();
    }
}

async function readMembers(bytes) {
    const members = new Map();
    const names = new Map();
    const zip = await yauzl.fromBufferPromise(bytes, { strictFileNames: true });
    try {
        for await (const entry of zip.eachEntry()) {
            const { fileName } = entry;
            const isDirectory = fileName.endsWith('/');
            const name = isDirectory ? fileName.slice(0, -1) : fileName;
            const fileType = (entry.externalFileAttributes >>> 16) & 0o170000;
            const expectedType = isDirectory ? 0o040000 : 0o100000;
            if (
                !name || name.split('/').some(part => !part || part === '.') ||
                /[\u0000-\u001F\u007F]/u.test(name) ||
                (fileType && fileType !== expectedType)
            ) {
                throw new Error(`Unsafe Core ZIP entry ${JSON.stringify(fileName)}.`);
            }
            if (names.has(name)) {
                throw new Error(`Duplicate Core ZIP entry ${JSON.stringify(name)}.`);
            }
            names.set(name, isDirectory);

            if (isDirectory || (name !== coreEntry && !Object.hasOwn(vendor.files, name))) {
                continue;
            }
            if (entry.uncompressedSize > MAX_MEMBER_SIZE) {
                throw new Error(`Core ZIP member ${name} exceeds 16 MiB.`);
            }
            members.set(name, await buffer(await zip.openReadStreamPromise(entry)));
        }
    } finally {
        zip.close();
    }

    for (const name of names.keys()) {
        let slash = name.lastIndexOf('/');
        while (slash !== -1) {
            if (names.get(name.slice(0, slash)) === false) {
                throw new Error(`Core ZIP entry ${JSON.stringify(name)} has a file as a parent.`);
            }
            slash = name.lastIndexOf('/', slash - 1);
        }
    }
    if (['highstock', 'highmaps', 'highcharts-gantt'].some(product => (
        names.has(`code/${product}.js`) || names.has(`code/${product}.src.js`)
    ))) {
        throw new Error('Expected a Core ZIP. Found another product entry point.');
    }
    return members;
}

function versionFrom(members) {
    const banner = members.get(coreEntry)?.subarray(0, 1024).toString('utf8') ?? '';
    const header = /^\s*[!;]?\/\*[\s\S]*?\*\//u.exec(banner)?.[0] ?? '';
    const version = /^\s*\* (?:@license )?Highcharts JS v(\d+\.\d+\.\d+[\w.+-]*)(?=\s|$)/mu.exec(header)?.[1];
    if (!version) {
        throw new Error(`Cannot determine the Core ZIP version from ${coreEntry}.`);
    }
    return version;
}

function inventoryVendors(members) {
    const locations = new Map();
    const shipped = new Set();
    const notes = [];

    for (const [location, evidence] of Object.entries(vendor.files)) {
        const member = members.get(location);
        if (!member) {
            notes.push(`${location} is missing. Expected SHA-256 ${evidence.sha256}.`);
            continue;
        }
        const observed = sha256(member);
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

export async function readZip(filePath) {
    const bytes = await readArchive(filePath);
    const members = await readMembers(bytes);
    const version = versionFrom(members);
    return {
        sha256: sha256(bytes),
        version,
        entrySha256: sha256(members.get(coreEntry)),
        ...inventoryVendors(members)
    };
}
