/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import scriptsMinify from '../libs/scripts-minify.js';
import { attributeBundle } from './core-bundle.mjs';

const first = 'es-modules/Core/First.js';
const master = 'es-modules/masters/highcharts.src.js';
const version = '1.2.3';
const source = `/** @license 🔥 Core fixture */
globalThis.wrapper(1);
;// ./code/${first}
globalThis.first(/** @preserve 🔥 */"foo.src.js", "foo.src.js", window.alpha);
;// external "unverified"
globalThis.external("external", window.beta);
;// ./code/es-modules/Core/Missing.js
globalThis.unpacked("unpacked", window.gamma);
;// ./code/${master}
globalThis.master("master", window.delta);
__webpack_exports__ = __webpack_exports__["default"];
/******/ globalThis.footer("runtime", window.epsilon);`;

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

async function fixture(sourceText = source) {
    const { code, map } = await scriptsMinify(sourceText);
    return {
        entry: 'highcharts.js',
        source: Buffer.from(sourceText),
        bundle: Buffer.from(code),
        map: Buffer.from(map),
        files: [[first, sha256('export const first = true;')], [master, sha256('export default {};')]],
        version
    };
}

test('attributes final UTF-8 byte spans across release rewrites and leaves other code unattributed', async () => {
    const inputs = await fixture();
    const { npm, zip, summary } = await attributeBundle(inputs);
    const firstBytes = Buffer.byteLength('globalThis.first(/** @preserve 🔥 */"foo.js","foo.js",window.alpha');
    const masterBytes = Buffer.byteLength('globalThis.master("master",window.delta');
    const attributedBytes = firstBytes + masterBytes;

    // The shipped map text rewrites the master marker too. Its raw replay
    // must still resolve the original .src.js path in the packed files.
    assert(inputs.map.includes('es-modules/masters/highcharts.js'));
    assert(!inputs.map.includes(master));
    assert.deepEqual(summary, {
        entrySha256: sha256(inputs.bundle),
        sourceSha256: sha256(inputs.source),
        mapSha256: sha256(inputs.map),
        bundleBytes: inputs.bundle.length,
        attributedBytes,
        unattributedBytes: inputs.bundle.length - attributedBytes,
        modules: [
            { path: first, packedSha256: inputs.files[0][1], attributedBytes: firstBytes, rangeCount: 1 },
            { path: master, packedSha256: inputs.files[1][1], attributedBytes: masterBytes, rangeCount: 1 }
        ]
    });
    for (const [inventory, location] of [[npm, 'highcharts.js'], [zip, 'code/highcharts.js']]) {
        const refs = [first, master].map(path => 'highcharts:module:' + path);
        assert.deepEqual(inventory.dependencies, [{ ref: 'product', dependsOn: refs }]);
        assert.deepEqual(inventory.components.map(component => component['bom-ref']), refs);
        for (const [index, component] of inventory.components.entries()) {
            assert.equal(component.name, inputs.files[index][0]);
            assert.deepEqual(component.evidence.occurrences, [{ location }]);
            assert.deepEqual(component.properties, [{
                name: 'highcharts:packed-esm:sha256', value: inputs.files[index][1]
            }]);
        }
    }
});

test('rejects a changed bundle or a modified SWC mapping with the same embedded source', async () => {
    const inputs = await fixture();
    await assert.rejects(attributeBundle({
        ...inputs, bundle: Buffer.concat([inputs.bundle, Buffer.from(' ')])
    }), /minified entry differs from SWC replay/u);

    const changedMap = JSON.parse(inputs.map);
    changedMap.mappings = '';
    await assert.rejects(attributeBundle({
        ...inputs, map: Buffer.from(JSON.stringify(changedMap))
    }), /source map differs from SWC replay/u);
});

test('omits an unclosed module and leaves a nonempty unknown bundle partial', async () => {
    const inputs = await fixture(`globalThis.wrapper(1);
;// ./code/${first}
globalThis.first(123, window.alpha);`);
    const { npm, zip, summary } = await attributeBundle(inputs);

    assert.deepEqual(npm, { components: [], dependencies: [] });
    assert.deepEqual(zip, npm);
    assert.deepEqual(summary.modules, []);
    assert.equal(summary.attributedBytes, 0);
    assert.equal(summary.unattributedBytes, inputs.bundle.length);
});
