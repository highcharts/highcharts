/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyzeReact, reactEntryPaths } from './react.mjs';

test('Grid React inventory binds the shared component to the matching rebuild', () => {
    const name = '@highcharts/grid-lite-react';
    const version = '3.3.0';
    const files = [
        ['dist/index.js', '6b06ab6304295593dc530cf7540babc92069cd49e83067dc4be02d534edfde08'],
        ['dist/index.d.ts', '4268d6d07a6ee7de194e38ca28ab3019a40cbe6fe1ba40b5d04eabe1a76b832d']
    ];
    const report = analyzeReact({ name, version, npm: { files } });
    const [shared] = report.components;
    assert.equal(shared.name, '@highcharts/grid-shared-react');
    assert.deepEqual(shared.evidence.occurrences, [{ location: 'dist/index.js' }]);
    assert.deepEqual(report.dependencies, [{ ref: 'product', dependsOn: [shared['bom-ref']] }]);
    assert.deepEqual(report.rebuild.matchedFiles, files);
    assert.match(report.notes[0], /original producer revision.+unresolved/u);

    const changed = analyzeReact({ name, version, npm: {
        files: [files[0], ['dist/index.d.ts', 'f'.repeat(64)]]
    } });
    assert.deepEqual(changed.components, []);
    assert.equal(changed.rebuild, undefined);
});

test('Chart React inventory records only packed entry points and their map declarations', () => {
    const name = '@highcharts/react';
    assert(reactEntryPaths(name).includes('Maps.js.map'));
    const files = ['Maps.js', 'Maps.js.map', 'Stock.js', 'Stock.js.map', 'scripts/expose-highcharts-types.mjs'];
    const entryText = new Map([
        ['Maps.js.map', JSON.stringify({ version: 3, file: 'Maps.js', sources: ['src/Maps.tsx'] })],
        ['Stock.js.map', 'invalid JSON']
    ]);
    const report = analyzeReact({ name, version: '5.5.0', npm: {
        files: files.map(path => [path, 'a'.repeat(64)]), entryText
    } });
    assert.deepEqual(report.entryPoints, [
        { path: 'Stock.js', sourceMap: { path: 'Stock.js.map' } },
        { path: 'Maps.js', sourceMap: { path: 'Maps.js.map', declaredSources: ['src/Maps.tsx'] } }
    ]);
    assert.deepEqual(report.auxiliaryScripts, ['scripts/expose-highcharts-types.mjs']);
    assert.deepEqual(report.embeddedCode, []);
    assert.deepEqual(report.components, []);
});

test('legacy wrapper inspects its original distribution paths', () => {
    const name = 'highcharts-react-official';
    const path = 'dist/highcharts-react.min.js';
    assert(reactEntryPaths(name).includes(path));
    const report = analyzeReact({ name, version: '3.2.3', npm: {
        files: [[path, 'a'.repeat(64)]], entryText: new Map()
    } });
    assert.deepEqual(report.entryPoints, [{ path }]);
    assert.deepEqual(report.components, []);
});
