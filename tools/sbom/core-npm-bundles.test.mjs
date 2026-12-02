/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import scriptsMinify from '../libs/scripts-minify.js';
import { analyzeAdditionalCoreNpmBundles } from './core-npm-bundles.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');

test('a sibling release map and the packed npm bytes must agree for additional chart attribution', async () => {
    const entry = 'highstock.js';
    const mod = 'es-modules/Core/Globals.js';
    const source = [';// ./code/' + mod, 'globalThis.test(window.a, window.b);', '/******/ globalThis.end();'].join('\n');
    const { code, map } = await scriptsMinify(source);
    const entryText = new Map([[entry, code], ['highstock.src.js', source]]);
    const files = [...entryText].map(([path, text]) => [path, hash(text)]);
    files.push([mod, hash('module')]);
    const npm = { files, entryText, version: '13.1.1' };
    const pins = { [entry]: hash(map) };
    const valid = await analyzeAdditionalCoreNpmBundles(npm, pins);
    assert.deepEqual(valid.inventories[0].components[0].evidence.occurrences, [{ location: entry }]);
    assert.equal(valid.summary.entries[0].mapSha256, pins[entry]);
    const stale = await analyzeAdditionalCoreNpmBundles(npm, { [entry]: hash('stale map') });
    assert.deepEqual(stale.inventories, []);
    assert.match(stale.summary.unavailable[0].reason, /source map differs/u);
    entryText.set(entry, code + ' ');
    files[0][1] = hash(code + ' ');
    const changed = await analyzeAdditionalCoreNpmBundles(npm, pins);
    assert.deepEqual(changed.inventories, []);
    assert.match(changed.summary.unavailable[0].reason, /entry differs/u);
});
