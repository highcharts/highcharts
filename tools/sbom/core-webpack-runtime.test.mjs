/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import scriptsMinify from '../libs/scripts-minify.js';
import { attributeBundle } from './core-bundle.mjs';
import { webpackRuntimeInventory, webpackRuntimeRegions } from './core-webpack-runtime.mjs';

const block = `/******/ /* webpack/runtime/hasOwnProperty shorthand */
/******/ __webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop));
/******/`;
const source = `const marker = '🚀';
${block}
globalThis.use(marker, __webpack_require__.o);`;

test('matches the complete supplier runtime block and verifies retained minified bytes', async () => {
    const sourceRegions = webpackRuntimeRegions(source);
    assert.deepEqual(sourceRegions, [{ name: 'hasOwnProperty shorthand', start: 2, end: 3 }]);
    const { code, map } = await scriptsMinify(source);
    const evidence = await attributeBundle({
        entry: 'entry.js', source, bundle: code, map, files: [], version: '13.1.1', sourceRegions
    });
    assert.equal(evidence.summary.attributedBytes, 0);
    assert(evidence.sourceRegions[0].attributedBytes > 0);
    assert(evidence.sourceRegions[0].rangeCount > 0);
    assert.deepEqual(webpackRuntimeInventory([{ path: 'entry.js' }, { path: 'entry.js' }])
        .components[0].evidence.occurrences, [{ location: 'entry.js' }]);
});

test('rejects a changed runtime or an exact block embedded in a string', () => {
    assert.deepEqual(webpackRuntimeRegions(source.replace('obj, prop));', 'obj, "other"));')), []);
    assert.deepEqual(webpackRuntimeRegions('const example = `\n' + block + '\n`;'), []);
});

test('verifies an emitted bootstrap declaration only with its exact supplier body', () => {
    const bootstrap = `/******/ \t// The require scope
/******/ \tvar __webpack_require__ = {};`;
    assert.deepEqual(webpackRuntimeRegions(bootstrap), [{ name: 'require scope', start: 0, end: 2 }]);
    assert.deepEqual(webpackRuntimeRegions(bootstrap.replace('{}', '{ change: true }')), []);
});
