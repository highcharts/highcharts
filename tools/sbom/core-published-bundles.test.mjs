/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import scriptsMinify from '../libs/scripts-minify.js';
import { analyzePublishedCoreBundles, publishedCoreBundleMember } from './core-published-bundles.mjs';

const modernModule = 'es-modules/Core/Shared.js';
const legacyModule = 'es5/' + modernModule;
const version = '13.1.1';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function markedSource(modulePath, value) {
    return `;// ./code/${modulePath}
globalThis.keep(${value}, window.alpha);
/******/ globalThis.footer(window.beta);`;
}

async function fixture(entries) {
    const members = new Map();
    const zipFiles = new Map([
        ['code/' + modernModule, digest('modern part')],
        ['code/' + legacyModule, digest('legacy part')]
    ]);
    for (const [entry, source] of entries) {
        const { code, map } = await scriptsMinify(source, entry.startsWith('esm/'));
        for (const [path, text] of [
            [entry, code],
            [entry.replace(/\.js$/u, '.src.js'), source],
            [entry + '.map', map]
        ]) {
            const bytes = Buffer.from(text);
            members.set('code/' + path, bytes);
            zipFiles.set('code/' + path, digest(bytes));
        }
    }
    const npmFiles = new Map([...zipFiles].filter(([path]) => !path.endsWith('.map'))
        .map(([path, sha256]) => [path.slice('code/'.length), sha256]));
    return { zip: { files: [...zipFiles], members }, npmFiles, version };
}

test('aggregates verified UMD, ESM and ES5 occurrences from the ZIP and uses exact npm files', async () => {
    const input = await fixture([
        ['modules/shared.js', markedSource(modernModule, 1)],
        ['esm/shared.js', markedSource(modernModule, 2) + '\nexport const compiledLongName = window.alpha;'],
        ['es5/shared.js', markedSource(legacyModule, 3)],
        ['only-zip.js', markedSource(modernModule, 4)],
        ['npm-map-mismatch.js', markedSource(modernModule, 6)],
        ['runtime.js', 'globalThis.keep(5, window.alpha);']
    ]);
    input.npmFiles.set(legacyModule, digest('different legacy file in npm'));
    input.npmFiles.set('only-zip.src.js', digest('different source in npm'));
    input.npmFiles.set('npm-map-mismatch.js.map', digest('different optional map in npm'));
    const { summary, zip, npm } = await analyzePublishedCoreBundles(input);
    assert.deepEqual([
        summary.candidates, summary.replayed, summary.mappedZipEntries,
        summary.matchingNpmEntries, summary.mappedNpmEntries
    ], [6, 6, 5, 4, 2]);
    assert.deepEqual(summary.unavailable, []);

    const names = ['es5/shared.js', 'esm/shared.js', 'modules/shared.js',
        'npm-map-mismatch.js', 'only-zip.js', 'runtime.js'];
    assert.deepEqual(summary.entries.map(({ entry }) => entry), names);
    const [legacy, esm, umd, mapMismatch, zipOnly, runtime] = summary.entries;
    assert.deepEqual(legacy.modules.map(({ path }) => path), [legacyModule]);
    assert.deepEqual(legacy.npm, { attributedBytes: 0, unattributedBytes: legacy.bundleBytes, moduleCount: 0 });
    assert.deepEqual(runtime.modules, []);
    assert.equal(runtime.attributedBytes, 0);
    assert.equal(runtime.unattributedBytes, runtime.bundleBytes);
    assert.equal(mapMismatch.npm, null);
    assert.equal(zipOnly.npm, null);
    for (const report of [esm, umd]) {
        assert.deepEqual(report.modules.map(({ path }) => path), [modernModule]);
        assert(report.attributedBytes > 0);
        assert.equal(report.npm.attributedBytes, report.attributedBytes);
        assert.equal(report.npm.moduleCount, 1);
    }
    const legacyRef = 'highcharts:module:' + legacyModule;
    const modernRef = 'highcharts:module:' + modernModule;
    assert.deepEqual(zip.dependencies, [{ ref: 'product', dependsOn: [legacyRef, modernRef] }]);
    assert.deepEqual(npm.dependencies, [{ ref: 'product', dependsOn: [modernRef] }]);
    assert.deepEqual(zip.components[0].properties, [
        { name: 'highcharts:packed-esm:sha256', value: digest('legacy part') }
    ]);
    assert.deepEqual(zip.components[1].evidence.occurrences, names.slice(1, 5).map(entry => ({
        location: 'code/' + entry
    })));
    assert.deepEqual(npm.components[0].evidence.occurrences, names.slice(1, 3).map(entry => ({ location: entry })));
});

test('isolates stale or missing members and keeps the remaining ZIP bundle evidence', async () => {
    const input = await fixture([
        ['unchanged.js', markedSource(modernModule, 1)],
        ['stale.js', markedSource(modernModule, 2)],
        ['missing.js', markedSource(modernModule, 3)]
    ]);
    const staleMap = JSON.parse(input.zip.members.get('code/stale.js.map'));
    staleMap.mappings = '';
    const staleMapBytes = Buffer.from(JSON.stringify(staleMap));
    input.zip.members.set('code/stale.js.map', staleMapBytes);
    input.zip.members.delete('code/missing.src.js');
    input.zip.files = input.zip.files.filter(([path]) => path !== 'code/missing.src.js')
        .map(([path, sha256]) => [path, path === 'code/stale.js.map' ? digest(staleMapBytes) : sha256]);
    const { summary, zip, npm } = await analyzePublishedCoreBundles(input);
    assert.equal(summary.candidates, 3);
    assert.equal(summary.replayed, 1);
    assert.deepEqual(summary.entries.map(({ entry }) => entry), ['unchanged.js']);
    assert.deepEqual(summary.unavailable, [
        { entry: 'missing.js', reason: 'Missing ZIP bundle, source or source map.' },
        { entry: 'stale.js', reason: 'The source map differs from SWC replay (stale.js)' }
    ]);
    assert.deepEqual(zip.components[0].evidence.occurrences, [{ location: 'code/unchanged.js' }]);
    assert.deepEqual(npm.components[0].evidence.occurrences, [{ location: 'unchanged.js' }]);
});

test('retains a verified empty ESM build with no occurrences', async () => {
    const input = await fixture([['esm/empty.js', 'const unused = 1;']]);
    const { summary, npm, zip } = await analyzePublishedCoreBundles(input);
    assert.equal(summary.replayed, 1);
    assert.equal(summary.mappedZipEntries, 0);
    assert.equal(summary.matchingNpmEntries, 1);
    assert.deepEqual(summary.unavailable, []);
    const [entry] = summary.entries;
    assert.equal(entry.bundleBytes, 0);
    assert.deepEqual(entry.modules, []);
    assert.deepEqual(entry.npm, { attributedBytes: 0, unattributedBytes: 0, moduleCount: 0 });
    assert.deepEqual(npm, { components: [], dependencies: [] });
    assert.deepEqual(zip, npm);
});

test('buffers the chart bundle triplets and excludes the packed ESM trees and vendors', () => {
    assert(publishedCoreBundleMember('code/esm/modules/exporting.js.map'));
    assert(publishedCoreBundleMember('code/es5/modules/exporting.src.js'));
    assert(!publishedCoreBundleMember('code/' + legacyModule));
    assert(!publishedCoreBundleMember('code/' + modernModule));
    assert(!publishedCoreBundleMember('code/lib/jspdf.js'));
    assert(!publishedCoreBundleMember('examples/sample/index.js'));
});
