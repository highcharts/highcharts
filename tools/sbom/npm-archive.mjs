/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import tar from 'tar-stream';

const packagePrefix = 'package/';

export function isPackagePath(path) {
    return !/[\\:\u0000-\u001f\u007f]/u.test(path) &&
        path.split('/').every(part => part && part !== '.' && part !== '..');
}

async function readMembers(archive, expected, entryPaths, observer) {
    const files = [];
    const entryText = new Map();
    const seen = new Set();
    let totalSize = 0;
    for await (const entry of archive) {
        const { name, type, linkname, size } = entry.header;
        assert(type === 'file' && !linkname, `Expected a regular candidate tar member: ${name}`);
        const path = name.slice(packagePrefix.length);
        assert(name.startsWith(packagePrefix) && isPackagePath(path),
            `Unexpected candidate tar path: ${name}`);
        assert(!seen.has(path), `Unexpected or duplicate candidate tar member: ${name}`);
        seen.add(path);
        totalSize += size;
        assert(totalSize <= 512 * 1024 * 1024 && seen.size <= 50000, 'npm inventory exceeds pilot limits');
        if (expected) {
            const packed = expected.get(path);
            assert(packed, `Unexpected or duplicate candidate tar member: ${name}`);
            assert.equal(size, packed.size, `Candidate tar member size mismatch: ${name}`);
        }
        const hash = createHash('sha256');
        const retain = entryPaths.has(path) || path === 'package.json';
        const observe = observer?.matches(path);
        const chunks = retain || observe ? [] : null;
        if (chunks) {
            assert(size <= 16 * 1024 * 1024, `npm evidence member too large: ${name}`);
        }
        for await (const bytes of entry) {
            hash.update(bytes);
            chunks?.push(bytes);
        }
        const digest = hash.digest('hex');
        if (expected) {
            assert.equal(digest, expected.get(path).digest, `Candidate tar member digest mismatch: ${name}`);
            expected.delete(path);
        }
        if (chunks) {
            const bytes = Buffer.concat(chunks);
            if (retain) {
                entryText.set(path, bytes.toString('utf8'));
            }
            if (observe) {
                observer.visit(path, bytes, digest);
            }
        }
        files.push([path, digest]);
    }
    if (expected) {
        assert.equal(expected.size, 0, `Candidate tar is missing a packed file: ${expected.keys().next().value}`);
    }
    assert(entryText.has('package.json'), 'Missing packed package.json');
    const manifest = JSON.parse(entryText.get('package.json'));
    entryText.delete('package.json');
    return { files: files.sort(([left], [right]) => (left < right ? -1 : Number(left > right))), manifest, entryText };
}

export async function inspectNpmTar(bytes, { expected, entryPaths = [], observer } = {}) {
    const archive = tar.extract();
    const [contents] = await Promise.all([
        readMembers(archive, expected, new Set(entryPaths), observer),
        pipeline(Readable.from([bytes]), createGunzip(), archive)
    ]);
    return contents;
}
