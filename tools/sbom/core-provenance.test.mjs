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
        ['distribution-files', 2994], ['compiled-modern-esm', 1058], ['locale-bundles', 12], ['esm-product-shims', 6],
        ['webpack-modern-sources', 282], ['webpack-modern-minified', 288]
    ]);
    assert.deepEqual(zip.summary.unavailable.map(({ id, expectedFiles }) => [id, expectedFiles]), [
        ['svg-graphics', 173], ['stylesheets', 25], ['raster-graphics', 151], ['fonts', 8],
        ['generated-examples', 171], ['locale-data-and-security-policy', 5],
        ['compiled-modern-esm', 1009], ['compiled-es5-esm', 1058], ['locale-bundles', 27], ['esm-product-shims', 9],
        ['webpack-modern-sources', 468], ['webpack-modern-minified', 240],
        ['webpack-es5-sources', 20], ['webpack-es5-minified', 34],
        ['webpack-es5-structural-ancestry', 130], ['webpack-es5-icon-discrepancy', 3],
        ['webpack-es5-polyfills', 1]
    ]);
});

test('binds ES5 structural discrepancy evidence to the exact ZIP source hashes and paths', () => {
    const files = [
        ['code/es5/modules/annotations-advanced.src.js', '795b69df39c2c674bddee7637901da60f104c985e3356c72eda10880e8da53b1'],
        ['code/es5/modules/annotations.src.js', 'f5930bec527b04d1ca5c19ce8d5e1e0e6c840ecffd8e45f6e19d7e8f4b339885'],
        ['code/es5/modules/stock-tools.src.js', '3848ca05bb9f58a29951af96be4c86feee00debb733501e3256c3d72737ac331']
    ];
    const id = 'webpack-es5-icon-discrepancy';
    const extra = [['code/es5/modules/stock-tools.js', files[2][1]], ['code/es5/modules/stock-tools.js.map', files[2][1]]];
    const result = coreFileProvenance('zip', [...extra, ...files.toReversed()]);
    assert.deepEqual(result.summary.verified.map(cohort => cohort.id), [id]);
    assert.deepEqual([...result.verifiedMembers].sort(), files.map(([path]) => path));
    assert.match(result.externalReferences[0].comment, /structural ancestry/u);
    assert.match(result.externalReferences[0].comment, /omits the closing parenthesis/u);
    const changed = [[files[0][0], '0'.repeat(64)], ...files.slice(1)];
    const renamed = [['code/es5/modules/other.src.js', files[0][1]], ...files.slice(1)];
    for (const stale of [changed, renamed]) {
        assert(!coreFileProvenance('zip', stale).summary.verified.some(cohort => cohort.id === id));
    }
    assert(!coreFileProvenance('npm', files).summary.verified.some(cohort => cohort.id === id));
});

test('binds the ZIP-only Webpack polyfills wrapper to its original path and bytes', () => {
    const path = 'code/es5/polyfills.js';
    const sha256 = 'e755e854b623786569fe6d25271c1b3ed97fb104407ab6459ba90ddf6c656d51';
    const files = [[path, sha256], [path + '.map', sha256]];
    const zip = coreFileProvenance('zip', files);
    assert.deepEqual([...zip.verifiedMembers], [path]);
    assert.deepEqual(zip.summary.verified.map(({ id }) => id), ['webpack-es5-polyfills']);
    assert.match(zip.externalReferences[0].comment, /ts\/masters-es5\/polyfills\.ts/u);
    assert.equal(coreFileProvenance('zip', [[path, '0'.repeat(64)]]).verifiedMembers.size, 0);
    assert.equal(coreFileProvenance('npm', files).verifiedMembers.size, 0);
});
