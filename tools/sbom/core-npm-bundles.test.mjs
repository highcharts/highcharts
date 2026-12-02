/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import scriptsMinify from '../libs/scripts-minify.js';
import { analyzeAdditionalCoreNpmBundles } from './core-published-bundles.mjs';

function hash(text) {
    return createHash('sha256').update(text).digest('hex');
}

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

test('keeps npm source runtime after a failed replay and withholds it for mismatching decoded bytes', async () => {
    const source = `/******/ /* webpack/runtime/hasOwnProperty shorthand */
/******/ __webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop));
/******/
globalThis.keep(__webpack_require__.o);`;
    const { code, map } = await scriptsMinify(source);
    const entries = ['stale.js', 'unverified.js', 'valid.js'];
    const entryText = new Map(entries.flatMap(entry => [[entry, code], [entry.replace('.js', '.src.js'), source]]));
    const files = new Map([...entryText].map(([path, text]) => [path, hash(text)]));
    files.set('unverified.src.js', hash(source + '\n// Different packed bytes.'));
    const pins = Object.fromEntries(entries.map(entry => [entry, hash(entry === 'stale.js' ? 'stale map' : map)]));
    const { summary, inventories } = await analyzeAdditionalCoreNpmBundles({
        entryText, files, version: '13.1.1'
    }, pins);

    assert.deepEqual(summary.entries.map(({ entry }) => entry), ['valid.js']);
    assert.deepEqual(summary.unavailable, [
        { entry: 'stale.js', reason: 'The source map differs from SWC replay (stale.js)' },
        { entry: 'unverified.js', reason: 'Decoded bundle or source differs from the packed bytes.' }
    ]);
    assert.equal(summary.webpackRuntime.length, 3);
    const [staleSource, validSource, validBundle] = summary.webpackRuntime;
    assert.deepEqual(staleSource, { path: 'stale.src.js', helpers: [{ name: 'hasOwnProperty shorthand' }] });
    assert.deepEqual(validSource, { ...staleSource, path: 'valid.src.js' });
    assert.equal(validBundle.path, 'valid.js');
    assert.equal(validBundle.helpers[0].name, 'hasOwnProperty shorthand');
    assert(validBundle.helpers[0].attributedBytes > 0);
    const components = inventories.flatMap(inventory => inventory.components);
    assert.equal(components.length, 1);
    const [runtime] = components;
    assert.equal(runtime['bom-ref'], 'highcharts:generated-source:webpack:runtime');
    assert.deepEqual(runtime.evidence.occurrences, ['stale.src.js', 'valid.js', 'valid.src.js'].map(location => ({ location })));
});
