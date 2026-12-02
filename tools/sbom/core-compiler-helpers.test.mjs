/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import scriptsMinify from '../libs/scripts-minify.js';
import { attributeBundle } from './core-bundle.mjs';
import { addMinifiedCompilerHelpers, coreCompilerHelperMember, inventoryCoreCompilerHelpers } from './core-compiler-helpers.mjs';

const standalone = 'code/es5/es-modules/Series/Example.js';
const bundle = 'code/es5/modules/example.src.js';
const spreadHelper = `var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};`;

function members(files) {
    return new Map(files.map(([path, source]) => [path, Buffer.from(source)]));
}

test('requires pinned initialization bytes in each independently shipped ES5 archive member', () => {
    const data = members([
        [bundle, 'const label = "🧪";\n(function () {\n' + spreadHelper +
            '\n' + spreadHelper.replace(/__spreadArray =/u, 'alias =')
                .replace(/\bthis\b/gu, 'undefined') + '\n})();'],
        ['code/es-modules/Example.js', spreadHelper],
        ['es5/es-modules/Example.js', spreadHelper],
        [standalone, spreadHelper]
    ]);
    const { dependencies, components, summary } = inventoryCoreCompilerHelpers({ version: '13.1.1', members: data });
    assert.deepEqual(summary, {
        files: [{ path: standalone, helpers: ['__spreadArray'] }, { path: bundle, helpers: ['__spreadArray'] }],
        unavailable: []
    });
    const [{ 'bom-ref': ref, licenses, evidence, ...component }] = components;
    assert.deepEqual(dependencies, [{ ref: 'product', dependsOn: [ref] }]);
    assert.deepEqual(licenses, [{ license: { id: 'Apache-2.0' } }]);
    assert.deepEqual(evidence.occurrences, [{ location: standalone }, { location: bundle }]);
    assert(!Object.hasOwn(component, 'purl'));
    assert(!Object.hasOwn(component, 'version'));
    assert(coreCompilerHelperMember(standalone));
    assert(!coreCompilerHelperMember('code/es5/modules/example.js'));
});

test('rejects lookalike strings, stale helper bodies and other releases', () => {
    const data = members([
        [standalone, 'const copiedExample = `' + spreadHelper + '`;'],
        [bundle, spreadHelper.replace('=== 2', '=== 3')]
    ]);
    const { dependencies, components, summary } = inventoryCoreCompilerHelpers({ version: '13.1.1', members: data });
    assert.deepEqual(dependencies, []);
    assert.deepEqual(components, []);
    assert.deepEqual(summary.files, []);
    assert.deepEqual(summary.unavailable, [{ path: bundle, reason: 'Unmatched compiler helpers: __spreadArray.' }]);
    assert.deepEqual(inventoryCoreCompilerHelpers({
        version: '13.1.2', members: members([[standalone, spreadHelper]])
    }), { components: [], dependencies: [], summary: { files: [], unavailable: [] } });
});

test('keeps the older extends template distinct from the release-lock compiler reference', () => {
    const olderExtends = `var __extends = (undefined && undefined.__extends) || (function () {
        var extendStatics = function(d, b) {
            extendStatics = Object.setPrototypeOf ||
                ({ __proto__: [] } instanceof Array && function(d, b) { d.__proto__ = b; }) ||
                function(d, b) { for (var p in b) if (b.hasOwnProperty(p)) d[p] = b[p]; };
            return extendStatics(d, b);
        };
        return function (d, b) {
            extendStatics(d, b);
            function __() { this.constructor = d; }
            d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
        };
    })();`;
    const { components, summary } = inventoryCoreCompilerHelpers({
        version: '13.1.1', members: members([[bundle, olderExtends]])
    });
    assert.deepEqual(summary, { files: [{ path: bundle, helpers: [], legacyExtends: true }], unavailable: [] });
    const [{ externalReferences, properties }] = components;
    assert(externalReferences.some(({ url }) => url.endsWith('typescript-3.9.10.tgz')));
    assert(properties.some(({ name }) => name === 'highcharts:emitted-helper:sha256:legacy-extends'));
    assert(!properties.some(({ name }) => name === 'highcharts:emitted-helper:sha256:__extends'));
});

test('matches the renamed assignment helper through its own binding', () => {
    const assignment = `var Chart_assign = (undefined && undefined.__assign) || function () {
        Chart_assign = Object.assign || function(t) {
            for (var s, i = 1, n = arguments.length; i < n; i++) {
                s = arguments[i];
                for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                    t[p] = s[p];
            }
            return t;
        };
        return Chart_assign.apply(this, arguments);
    };`;
    const { summary } = inventoryCoreCompilerHelpers({
        version: '13.1.1',
        members: members([
            [bundle, assignment],
            [standalone, assignment.replace('return Chart_assign.apply', 'return Another_assign.apply')]
        ])
    });
    assert.deepEqual(summary, {
        files: [{ path: bundle, helpers: ['__assign'] }],
        unavailable: [{ path: standalone, reason: 'Unmatched compiler helpers: __assign.' }]
    });
});

test('maps retained helper fallback bytes without changing the surrounding first-party module', async () => {
    const path = 'es5/es-modules/Series/Example.js';
    const source = `;// ./code/${path}
globalThis.keep('🙂'); ${spreadHelper}
globalThis.keep(__spreadArray);
/******/ globalThis.keep('entry');`;
    const archive = inventoryCoreCompilerHelpers({ version: '13.1.1', members: members([[bundle, source]]) });
    const { code, map } = await scriptsMinify(source);
    const artifact = {
        entry: 'es5/modules/example.js',
        source,
        bundle: code,
        map,
        files: [[path, createHash('sha256').update(source).digest('hex')]],
        version: '13.1.1'
    };
    const baseline = await attributeBundle(artifact);
    const evidence = await attributeBundle({ ...artifact, sourceByteRanges: archive.sourceRanges.get(bundle) });
    assert.deepEqual(evidence.summary, baseline.summary);
    assert.equal(evidence.sourceByteRanges.length, 1);
    const [helper] = evidence.sourceByteRanges;
    assert.equal(helper.name, '__spreadArray');
    assert(helper.attributedBytes > 0 && helper.attributedBytes < evidence.summary.attributedBytes);
    assert(helper.rangeCount > 0);
    const minified = { path: 'code/' + artifact.entry, helpers: evidence.sourceByteRanges };
    addMinifiedCompilerHelpers(archive, [minified]);
    assert.deepEqual(archive.summary.minifiedFiles, [minified]);
    assert.deepEqual(archive.components[0].evidence.occurrences, [{ location: bundle }, { location: minified.path }]);
    await assert.rejects(attributeBundle({
        ...artifact, map: map + ' ', sourceByteRanges: archive.sourceRanges.get(bundle)
    }), /source map differs/u);
});

test('does not carry a tree-shaken compiler helper into the minified file', async () => {
    const source = `(function() {
${spreadHelper}
})();\nglobalThis.keep('visible');`;
    const archive = inventoryCoreCompilerHelpers({ version: '13.1.1', members: members([[bundle, source]]) });
    const { code, map } = await scriptsMinify(source);
    const evidence = await attributeBundle({
        entry: 'es5/modules/example.js', source, bundle: code, map, files: [], version: '13.1.1',
        sourceByteRanges: archive.sourceRanges.get(bundle)
    });
    assert(archive.sourceRanges.get(bundle).length > 0);
    assert(!Object.hasOwn(evidence, 'sourceByteRanges'));
});
