/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import tar from 'tar-stream';
import { verifyCandidateDirectory } from '../nightly-package-validation-prototype/package-evidence.mjs';

const packageName = 'highcharts';
const packagePrefix = 'package/';

function isPackagePath(path) {
    return !/[\\:\u0000-\u001f\u007f]/u.test(path) &&
        path.split('/').every(part => part && part !== '.' && part !== '..');
}

async function readMembers(archive, expected) {
    const files = [];
    let manifest;
    for await (const entry of archive) {
        const { name, type, linkname, size } = entry.header;
        assert(type === 'file' && !linkname, `Expected a regular candidate tar member: ${name}`);
        const path = name.slice(packagePrefix.length);
        assert(name.startsWith(packagePrefix) && isPackagePath(path),
            `Unexpected candidate tar path: ${name}`);
        const packed = expected.get(path);
        assert(packed, `Unexpected or duplicate candidate tar member: ${name}`);
        assert.equal(size, packed.size, `Candidate tar member size mismatch: ${name}`);

        const hash = createHash('sha256');
        const manifestChunks = path === 'package.json' ? [] : null;
        for await (const bytes of entry) {
            hash.update(bytes);
            manifestChunks?.push(bytes);
        }
        const digest = hash.digest('hex');
        assert.equal(digest, packed.digest, `Candidate tar member digest mismatch: ${name}`);
        if (manifestChunks) {
            manifest = JSON.parse(Buffer.concat(manifestChunks));
        }
        expected.delete(path);
        files.push([path, digest]);
    }
    assert.equal(expected.size, 0, `Candidate tar is missing a packed file: ${expected.keys().next().value}`);
    return { files: files.sort(([left], [right]) => (left < right ? -1 : Number(left > right))), manifest };
}

// The input is the candidate subdirectory of the Nightly validation artifact.
export async function readCandidate(directory, identity, expectedDigest) {
    const { version, build, buildManifestSha256, pack, files, tarball } = verifyCandidateDirectory(
        directory, packageName, identity, expectedDigest
    );
    const digests = new Map(files);
    const expected = new Map();
    for (const file of pack.files) {
        const path = file.path.replace(/^\.\//u, '');
        assert(isPackagePath(path), `Unexpected candidate pack path: ${path}`);
        assert(Number.isSafeInteger(file.size) && file.size >= 0, `Invalid candidate pack size: ${path}`);
        expected.set(path, { digest: digests.get(path), size: file.size });
    }

    const archive = tar.extract();
    const [{ files: verified, manifest }] = await Promise.all([
        readMembers(archive, expected),
        pipeline(Readable.from([tarball]), createGunzip(), archive)
    ]);
    assert.equal(manifest?.name, packageName, 'Candidate package name differs from npm pack');
    assert.equal(manifest.version, version, 'Candidate version differs from npm pack');
    return { name: packageName, version, sha256: expectedDigest, files: verified, manifest, build, buildManifestSha256 };
}
