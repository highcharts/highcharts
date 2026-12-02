/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { addCoreDocumentGraph, analyzePublishedCoreExamples, publishedCoreExampleMember } from './core-examples.mjs';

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

test('adds exact document edges and reuses existing file identities without carrying wrong-file evidence', () => {
    const page = 'examples/demo/index.html';
    const script = 'code/chart.js';
    const theme = 'code/css/theme.css';
    const base = 'code/css/base.css';
    const bad = 'code/css/changed.css';
    const font = 'graphics/font.woff2';
    const fixture = {
        [page]: `<script src="../../${script}"></script>
<script type="module">import '../../${script}'; import 'mapped'; import(modulePath);</script>
<script>const broken = '</script>
<link rel="stylesheet" href="../../${theme}">
<link rel="stylesheet" href="../../${bad}">`,
        [theme]: '@import "base.css"; @import "missing.css"; @import "https://example.net/theme.css";',
        [base]: '@font-face { src: url("../../graphics/font.woff2"); }',
        [bad]: '@import "old.css";',
        [script]: 'void 0;',
        [font]: 'font fixture'
    };
    const files = new Map(Object.entries(fixture).map(([path, data]) => [path, sha256(data)]));
    const members = new Map(Object.entries(fixture).map(([path, data]) => [path, Buffer.from(data)]));
    members.set(bad, Buffer.from('@import "substitution.css";'));
    const { summary, ...details } = analyzePublishedCoreExamples({ files, members });
    function existing(name, ref, path, content) {
        details.components.push({
            type: 'file',
            name,
            'bom-ref': ref,
            hashes: [{ alg: 'SHA-256', content }],
            evidence: { occurrences: [{ location: path }] }
        });
    }
    existing('chart.js', 'highcharts:module:chart.js', script, files.get(script));
    existing('font.woff2', 'highcharts:font:font.woff2', font, files.get(font));
    addCoreDocumentGraph(details, { files, ...summary });
    const components = new Map(details.components.map(component => [component['bom-ref'], component]));
    const graph = new Map(details.dependencies.map(({ ref, dependsOn }) => [ref, dependsOn]));
    assert.equal(components.size, details.components.length);
    assert.equal(components.size, 6);
    assert.deepEqual(graph.get('highcharts:example:' + page), [
        'highcharts:module:chart.js', 'highcharts:file:' + theme, 'highcharts:file:' + bad
    ]);
    assert.deepEqual(graph.get('highcharts:file:' + theme), ['highcharts:file:' + base]);
    assert.deepEqual(graph.get('highcharts:file:' + base), ['highcharts:font:font.woff2']);
    assert(!graph.has('highcharts:file:' + bad));
    assert.deepEqual(components.get('highcharts:file:' + bad).properties, [{
        name: 'highcharts:document:analysis-unavailable', value: 'Member bytes disagree with archive evidence.'
    }]);
    assert.equal(summary.stylesheets.find(({ path }) => path === bad).error,
        'Member bytes disagree with archive evidence.');
    const pageProperties = components.get('highcharts:example:' + page).properties;
    assert(pageProperties.some(property => property.name === 'highcharts:document:inline-script-parse-error'));
    assert.deepEqual(pageProperties.filter(property => property.name === 'highcharts:document:reference')
        .map(({ value }) => JSON.parse(value)).filter(({ kind }) => kind === 'module-import')
        .map(({ status, expression }) => [status, expression]), [
        ['shipped', '\'../../code/chart.js\''], ['loader-specifier', '\'mapped\''], ['dynamic', 'modulePath']
    ]);
    const style = components.get('highcharts:file:' + theme);
    assert.deepEqual(style.externalReferences.map(({ url }) => url), ['https://example.net/theme.css']);
    assert(!components.get('highcharts:example:' + page).externalReferences);
    const styleProperties = style.properties.filter(property => property.name === 'highcharts:document:reference')
        .map(({ value }) => JSON.parse(value));
    assert(styleProperties.some(({ reference, status }) => reference === 'missing.css' && status === 'missing'));
    assert(styleProperties.every(({ scope }) => scope === 'optional-runtime'));
});
