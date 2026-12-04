/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import { buffer } from 'node:stream/consumers';
import yauzl from 'yauzl';

const MiB = 1024 * 1024;
const maxArchiveBytes = 128 * MiB;
const maxMemberBytes = 16 * MiB;
const maxUnpackedBytes = 512 * MiB;

async function readArchive(path) {
    const file = await open(path, 'r');
    try {
        const stats = await file.stat();
        assert(stats.isFile() && stats.size <= maxArchiveBytes,
            'ZIP must be a regular file of at most 128 MiB');
        // Hash and inspect the same bytes, even if the input changes during the read.
        const bytes = await buffer(file.createReadStream({ autoClose: false, end: maxArchiveBytes }));
        assert.equal(bytes.length, stats.size, 'ZIP size changed while reading');
        return bytes;
    } finally {
        await file.close();
    }
}

export async function inspectZip(filePath, { include = () => true, read = () => false, observer } = {}) {
    const bytes = await readArchive(filePath);
    const archive = await yauzl.fromBufferPromise(bytes, { strictFileNames: true });
    const names = new Set();
    const directories = new Set();
    const members = new Map();
    const files = [];
    let unpackedBytes = 0;
    try {
        assert(archive.entryCount <= 50000, 'ZIP inventory exceeds 50000 entries');
        for await (const entry of archive.eachEntry()) {
            const directory = entry.fileName.endsWith('/');
            const path = directory ? entry.fileName.slice(0, -1) : entry.fileName;
            const fileType = (entry.externalFileAttributes >>> 16) & 0o170000;
            const expectedType = directory ? 0o040000 : 0o100000;
            assert(
                !/[\\:\u0000-\u001f\u007f]/u.test(path) &&
                path.split('/').every(part => part && part !== '.' && part !== '..') &&
                (!fileType || fileType === expectedType),
                `Unsafe ZIP entry: ${JSON.stringify(entry.fileName)}`
            );
            assert(!names.has(path) && !directories.has(path), `Duplicate ZIP entry: ${path}`);
            if (directory) {
                directories.add(path);
                continue;
            }
            names.add(path);
            if (!include(path)) {
                continue;
            }
            assert(entry.uncompressedSize <= maxMemberBytes, `ZIP member exceeds 16 MiB: ${path}`);
            unpackedBytes += entry.uncompressedSize;
            assert(unpackedBytes <= maxUnpackedBytes, 'ZIP inventory exceeds 512 MiB unpacked');

            const retain = read(path);
            const observe = observer?.matches(path);
            const chunks = retain || observe ? [] : null;
            const hash = createHash('sha256');
            for await (const chunk of await archive.openReadStreamPromise(entry)) {
                hash.update(chunk);
                chunks?.push(chunk);
            }
            const digest = hash.digest('hex');
            if (chunks) {
                const member = Buffer.concat(chunks);
                if (retain) {
                    members.set(path, member);
                }
                if (observe) {
                    observer.visit(path, member, digest);
                }
            }
            files.push([path, digest]);
        }
    } finally {
        archive.close();
    }

    for (const path of [...names, ...directories]) {
        let slash = path.lastIndexOf('/');
        while (slash !== -1) {
            assert(!names.has(path.slice(0, slash)), `ZIP entry has a file as its parent: ${path}`);
            slash = path.lastIndexOf('/', slash - 1);
        }
    }
    files.sort(([left], [right]) => left < right ? -1 : Number(left > right));
    return { sha256: createHash('sha256').update(bytes).digest('hex'), files, members, names, directories };
}
