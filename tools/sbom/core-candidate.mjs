/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { verifyCandidateDirectory } from '../nightly-package-validation-prototype/package-evidence.mjs';

import { inspectNpmTar, isPackagePath } from './npm-archive.mjs';

const packageName = 'highcharts';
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

    const { files: verified, manifest } = await inspectNpmTar(tarball, { expected });
    assert.equal(manifest?.name, packageName, 'Candidate package name differs from npm pack');
    assert.equal(manifest.version, version, 'Candidate version differs from npm pack');
    return { name: packageName, version, sha256: expectedDigest, files: verified, manifest, build, buildManifestSha256 };
}
