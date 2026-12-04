/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import scriptsMinify from '../libs/scripts-minify.js';
import { addCoreUmdGraph, observeCoreModuleGraphs, observeCoreUmd } from './core-umd-graph.mjs';

const amdName = 'highcharts/highcharts';
const providerRef = 'highcharts:amd:' + amdName;

function wrapper(name, dependencies = [amdName]) {
    const moduleArgs = dependencies.length ? 'root["_Highcharts"]["Series"]["types"]' : '';
    const browserArgs = dependencies.length ? 'root["Highcharts"]["Series"]["types"]' : '';
    const callback = dependencies.length ? 'function (amd1) { return factory(amd1["Series"]["types"]); }' : 'factory';
    return `/*! Release */
(function webpackUniversalModuleDefinition(root, factory) {
    if(typeof exports === 'object' && typeof module === 'object')
        module.exports = factory(${moduleArgs});
    else if(typeof define === 'function' && define.amd)
        define(${JSON.stringify(name)}, ${JSON.stringify(dependencies)}, ${callback});
    else if(typeof exports === 'object')
        exports["highcharts/test"] = factory(${moduleArgs});
    else
        root["Highcharts"] = factory(${browserArgs});
})(typeof window === 'undefined' ? this : window, function (series) {
    return series || {};
});`;
}

function archive(prefix, inputs) {
    const observer = observeCoreUmd(prefix);
    const files = inputs.map(([path, source]) => {
        assert(observer.matches(path));
        const bytes = Buffer.from(source);
        const sha256 = createHash('sha256').update(bytes).digest('hex');
        observer.visit(path, bytes, sha256);
        return [path, sha256];
    });
    return { files, members: observer.members, version: '13.1.1', prefix };
}

test('keeps separate archive paths and identifies same-layout AMD alias candidates', async () => {
    const source = wrapper('highcharts/modules/example');
    const minified = (await scriptsMinify(source)).code;
    const provider = wrapper(amdName, []);
    const rows = [
        ['highcharts.js', provider], ['highcharts-other.js', provider],
        ['es5/highcharts.js', provider], ['modules/example.src.js', source],
        ['modules/example.js', minified], ['es5/modules/example.js', minified]
    ];
    const details = {
        components: [{ type: 'file', 'bom-ref': 'unrelated', name: 'unrelated' }],
        dependencies: [{ ref: 'highcharts:module:modules/example.js', dependsOn: ['unrelated'] }]
    };
    addCoreUmdGraph(details, archive('code/', rows.map(([path, text]) => ['code/' + path, text])));
    const { totals, entries, unavailable, amdModules, pairDifferences } = details.umdDependencyEvidence;
    assert.deepEqual(totals, { files: 6, pairs: 1, matchedPairs: 1, amdReferences: 3, amdEdges: 3, directRequires: 0 });
    assert.deepEqual(unavailable, []);
    assert.deepEqual(pairDifferences, []);
    const entry = entries.find(({ path }) => path === 'code/modules/example.js');
    assert.deepEqual(entry.commonjs, { paths: [['_Highcharts', 'Series', 'types']], modules: [] });
    assert.deepEqual(entry.exports, entry.commonjs);
    assert.deepEqual(entry.browser, { paths: [['Highcharts', 'Series', 'types']], modules: [] });
    assert.deepEqual(amdModules[0].resolution.map(({ layout, providers }) => [layout, providers.map(({ path }) => path)]), [
        ['es5', ['code/es5/highcharts.js']], ['modern', ['code/highcharts-other.js', 'code/highcharts.js']]
    ]);
    const graph = new Map(details.dependencies.map(({ ref, dependsOn }) => [ref, dependsOn]));
    assert.deepEqual(graph.get('highcharts:module:modules/example.js'), ['unrelated', providerRef]);
    assert(!graph.has(providerRef));
    assert(!graph.get('product').includes(providerRef));
    assert.equal(details.components.find(({ 'bom-ref': ref }) => ref === providerRef).scope, 'optional');
});

test('withholds stale and malformed observations and retains independent wrappers', () => {
    const source = wrapper('highcharts/modules/example');
    const inputs = archive('', [
        ['modules/example.src.js', source],
        ['modules/example.js', source.replace(JSON.stringify([amdName]), '[unknown]')],
        ['modules/stale.js', source],
        ['modules/changed.js', source.replaceAll('root["_Highcharts"]["Series"]["types"]', 'require("some-package")')]
    ]);
    inputs.files[2][1] = '0'.repeat(64);
    const details = { components: [], dependencies: [] };
    addCoreUmdGraph(details, inputs);
    const { totals, unavailable, pairDifferences, amdModules } = details.umdDependencyEvidence;
    assert.equal(totals.files, 2);
    assert.equal(totals.directRequires, 1);
    assert.deepEqual(amdModules[0].resolution, [{ layout: 'modern', status: 'loader-selected', providers: [] }]);
    assert.deepEqual(unavailable.map(({ path }) => path),
        ['modules/example.js', 'modules/stale.js', 'modules/changed.js']);
    assert.match(pairDifferences[0].reason, /No verified minified wrapper/u);
});

test('routes ESM, declarations and UMD separately while observing the same archive stream', () => {
    const observer = observeCoreModuleGraphs('code/');
    assert(!observer.matches('code/lib/jspdf.js'));
    assert(!observer.matches('code/modules/example.js.map'));
    for (const [path, source] of [
        ['code/es5/modules/example.js', wrapper('highcharts/modules/example')],
        ['code/esm/modules/example.js', 'export default {};'],
        ['code/modules/example.d.ts', 'export {};']
    ]) {
        assert(observer.matches(path));
        observer.visit(path, Buffer.from(source), '1'.repeat(64));
    }
    assert.deepEqual([...observer.umdMembers.keys()], ['code/es5/modules/example.js']);
    assert.deepEqual([...observer.esmMembers.keys()], ['code/esm/modules/example.js', 'code/modules/example.d.ts']);
});
