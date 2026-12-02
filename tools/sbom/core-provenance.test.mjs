/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { coreFileProvenance, verifyFileCohorts } from './core-provenance.mjs';

function digest(pairs) {
    return createHash('sha256').update(JSON.stringify(pairs) + '\n').digest('hex');
}

test('binds each file cohort to sorted paths and member hashes', () => {
    const rows = [['gfx/a.svg', 'a'.repeat(64)], ['gfx/b.svg', 'b'.repeat(64)]];
    const raster = [['graphics/a.png', 'c'.repeat(64)]];
    const svgEvidence = { id: 'svg', files: 2, sha256: digest(rows) };
    const rasterEvidence = { id: 'raster', files: 1, sha256: digest(raster) };
    const cohorts = [
        { ...svgEvidence, matches: path => path.endsWith('.svg') },
        { ...rasterEvidence, matches: path => path.endsWith('.png') }
    ];
    assert.deepEqual(verifyFileCohorts([...raster, ...rows.slice().reverse()], cohorts), {
        verified: [svgEvidence, rasterEvidence], unavailable: []
    });

    const changed = [rows[0], [rows[1][0], 'd'.repeat(64)]];
    const result = verifyFileCohorts([...changed, ...raster], cohorts);
    assert.deepEqual(result.verified, [rasterEvidence]);
    assert.deepEqual(result.unavailable, [{
        id: 'svg',
        expectedFiles: 2,
        expectedSha256: svgEvidence.sha256,
        observedFiles: 2,
        observedSha256: digest(changed)
    }]);
    const removed = verifyFileCohorts([rows[0], ...raster], cohorts);
    assert.deepEqual(removed.verified, [rasterEvidence]);
    assert.equal(removed.unavailable[0].observedFiles, 1);
});

test('withholds VCS references when published file cohorts do not match', () => {
    const fixture = [['code/css/changed.css', 'a'.repeat(64)]];
    const npm = coreFileProvenance('npm', fixture);
    const zip = coreFileProvenance('zip', fixture);
    assert.deepEqual(npm.externalReferences, []);
    assert.deepEqual(zip.externalReferences, []);
    assert.deepEqual(npm.summary.verified, []);
    assert.deepEqual(zip.summary.verified, []);
    assert.deepEqual(npm.summary.unavailable.map(({ id, expectedFiles }) => [id, expectedFiles]), [
        ['distribution-files', 2994], ['compiled-modern-esm', 1058], ['locale-bundles', 12], ['esm-product-shims', 6]
    ]);
    assert.deepEqual(zip.summary.unavailable.map(({ id, expectedFiles }) => [id, expectedFiles]), [
        ['svg-graphics', 173], ['stylesheets', 25], ['raster-graphics', 151], ['fonts', 8],
        ['compiled-modern-esm', 1009], ['compiled-es5-esm', 1058], ['locale-bundles', 27], ['esm-product-shims', 9]
    ]);
});
