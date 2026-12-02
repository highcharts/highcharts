/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { analyzePublishedCoreExamples, publishedCoreExampleMember } from './core-examples.mjs';

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

test('inventories optional example script and stylesheet references and shipped inline scripts', () => {
    const path = 'examples/demo/index.html';
    const classic = 'globalThis.exampleFixture = "π";';
    const module = 'export const demo = 1;';
    const fixture = {
        [path]: `<!doctype html>
<script src="../../code/chart%20file.js?v=1#test"></script>
<script src="//cdn.example.net/chart.js"></script>
<script src="../../code/missing.js"></script>
<script src="/outside.js"></script>
<script src="data:text/javascript,void%200"></script>
<script src="../../code/%ff.js"></script>
<script>${classic}</script>
<script type="module">${module}</script>
<script type="application/json">{"example":"data"}</script>
<script type="application/ld+json" src="https://cdn.example.net/json"></script>
<textarea><script src="ignored.js"></script></textarea>
<link rel="StyleSheet" href="../../css/demo.css">
<link rel="icon" href="ignored.ico">
<style>@import url(https://cdn.example.net/theme.css);</style>`,
        'examples/outside/index.html': '<base href="https://assets.example.net/theme/"><script src="demo.js"></script>',
        'index.html': '<a href="examples/demo/index.html">Examples</a>',
        'code/chart file.js': 'void 0;',
        'css/demo.css': '@import "next.css";',
        'css/next.css': '@import "demo.css"; @import "missing.css";'
    };
    const files = Object.entries(fixture).map(([name, bytes]) => [name, sha256(bytes)]);
    const members = new Map(Object.entries(fixture)
        .filter(([name]) => publishedCoreExampleMember(name))
        .map(([name, bytes]) => [name, Buffer.from(bytes)]));
    const { summary, components, dependencies } = analyzePublishedCoreExamples({ files, members });
    const page = summary.pages.find(candidate => candidate.path === path);
    assert.equal(page.sha256, sha256(fixture[path]));
    assert.deepEqual(page.inlineScripts, [['classic', classic], ['module', module]].map(([type, text]) => ({
        type, scope: 'shipped', sha256: sha256(text), bytes: Buffer.byteLength(text)
    })));
    assert.deepEqual(page.references.filter(reference => reference.kind === 'script').map(({ status }) => status),
        ['shipped', 'external', 'missing', 'outside-archive', 'unsupported-scheme', 'invalid']);
    assert.deepEqual(page.references[0], {
        kind: 'script',
        source: path,
        reference: '../../code/chart%20file.js?v=1#test',
        scope: 'optional-runtime',
        status: 'shipped',
        target: 'code/chart file.js',
        sha256: sha256(fixture['code/chart file.js'])
    });
    assert.equal(page.references[1].url, 'https://cdn.example.net/chart.js');
    assert(!Object.hasOwn(page.references[1], 'sha256'));
    assert.deepEqual(page.references.filter(reference => reference.kind.startsWith('stylesheet'))
        .map(({ kind, source, target, status }) => [kind, source, target ?? '', status]), [
        ['stylesheet', path, 'css/demo.css', 'shipped'],
        ['stylesheet-import', path, '', 'external'],
        ['stylesheet-import', 'css/demo.css', 'css/next.css', 'shipped'],
        ['stylesheet-import', 'css/next.css', 'css/demo.css', 'shipped'],
        ['stylesheet-import', 'css/next.css', 'css/missing.css', 'missing']
    ]);
    const outside = summary.pages.find(candidate => candidate.path === 'examples/outside/index.html');
    assert.equal(outside.references[0].url, 'https://assets.example.net/theme/demo.js');
    assert.deepEqual(summary.totals, {
        pages: 3, inlineScripts: 2, shippedReferences: 4, externalReferences: 3, unresolvedReferences: 5
    });
    assert.equal(components.length, 1);
    assert.equal(components[0].scope, 'optional');
    assert.deepEqual(components[0].hashes, [{ alg: 'SHA-256', content: page.sha256 }]);
    assert.deepEqual(components[0].evidence.occurrences, [{ location: path }]);
    assert.deepEqual(dependencies, [{ ref: 'product', dependsOn: [components[0]['bom-ref']] }]);
    assert.deepEqual(summary.stylesheets.map(sheet => [sheet.path, sheet.references.map(({ status }) => status)]), [
        ['css/demo.css', ['shipped']], ['css/next.css', ['shipped', 'missing']]
    ]);
});

test('reports parser failures and resolves only statically supported script and CSS expressions', () => {
    const path = 'examples/gauge-clock/index.html';
    const html = `<script>
const label = '🧪';
fetch('../../data/report.json');
const url = \`https://api.example.net/\${label}\`;
Highcharts.ajax({ url });
Highcharts.chart({ csvURL: 'https://data.example.net/data.csv',
    image: 'https://img.example.net/' + 'chart.png', symbol: 'url(../../gfx/icon.svg)' });
Math.easeOutBounce = function () { return 0; };
</script>
<script>const broken = '</script>
<style>/* url(ignored-comment.png) */ @layer states { div {
    content: "url(ignored-content.png)";
    background-image: url('../../gfx/icon.svg');
} }</style>
<div style="background-image: url(https://assets.example.net/chart.png)"></div>`;
    const files = [[path, sha256(html)], ['data/report.json', 'a'.repeat(64)], ['gfx/icon.svg', 'b'.repeat(64)]];
    const { summary, components, dependencies } = analyzePublishedCoreExamples({
        files, members: new Map([[path, Buffer.from(html)]])
    });
    const [page] = summary.pages;
    assert.deepEqual(page.references.map(({ kind, status, expression, target, url }) =>
        [kind, status, expression ?? null, target ?? url ?? null]), [
        ['fetch', 'shipped', '\'../../data/report.json\'', 'data/report.json'],
        ['ajax', 'dynamic', 'url', null],
        ['csv-source', 'external', '\'https://data.example.net/data.csv\'', 'https://data.example.net/data.csv'],
        ['chart-image', 'external', '\'https://img.example.net/\' + \'chart.png\'', 'https://img.example.net/chart.png'],
        ['chart-image', 'shipped', '\'url(../../gfx/icon.svg)\'', 'gfx/icon.svg'],
        ['css-asset', 'shipped', null, 'gfx/icon.svg'],
        ['css-asset', 'external', null, 'https://assets.example.net/chart.png']
    ]);
    assert(page.references.every(reference => reference.scope === 'optional-runtime'));
    assert.equal(page.inlineScripts.length, 2);
    assert(!Object.hasOwn(page.inlineScripts[0], 'parseError'));
    assert.match(page.inlineScripts[1].parseError.message, /Unterminated string constant/u);
    assert.deepEqual(components.map(component => component['bom-ref']), ['highcharts:example:' + path]);
    assert.deepEqual(dependencies, [{ ref: 'product', dependsOn: ['highcharts:example:' + path] }]);
});
