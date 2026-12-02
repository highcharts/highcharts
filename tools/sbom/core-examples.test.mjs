/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { pinnedExampleReferences } from './core-example-urls.mjs';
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
<script src="//cdn.example.net/chart.js" integrity=" sha256-fixture "></script>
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
    assert.equal(page.references[1].integrity, 'sha256-fixture');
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

test('identifies the external Math.js dependency only from the pinned example and integrity', () => {
    const path = 'examples/combo-regression/index.html';
    const pageDigest = 'de9acd275cac37bc5765885b565a193a7a1485235c01874ef7be3860b873a668';
    const ref = 'pkg:npm/mathjs@14.5.2';
    const url = 'https://cdnjs.cloudflare.com/ajax/libs/mathjs/14.5.2/math.js';
    const integrity = 'sha512-5hEtzdapTmMV7yRGaMfgiw/LQDg/XFzj732lqeuMhvoofnXRIr6h+C/Qt4M61UrkiT3LwbusfC1+uohWyEYFKg==';
    const reference = {
        source: path,
        kind: 'script',
        status: 'external',
        scope: 'optional-runtime',
        reference: url,
        url,
        integrity
    };
    const page = {
        path,
        sha256: pageDigest,
        inlineScripts: [],
        references: [reference]
    };
    function graph(document, digest = document.sha256) {
        const details = { components: [], dependencies: [] };
        const files = [[document.path, digest]];
        addCoreDocumentGraph(details, { files, pages: [document], stylesheets: [] });
        assert.deepEqual(files, [[document.path, digest]]);
        return details;
    }
    const { components, dependencies } = graph(page);
    const dependency = components.find(component => component['bom-ref'] === ref);
    assert.deepEqual([dependency.name, dependency.version, dependency.purl, dependency.scope], ['mathjs', '14.5.2', ref, 'optional']);
    assert.deepEqual(dependency.licenses, [{ license: { id: 'Apache-2.0' } }]);
    assert.deepEqual(dependency.properties, [
        { name: 'highcharts:external-resource:verification', value: 'subresource-integrity' }
    ]);
    assert.equal(dependency.externalReferences[0].url, url);
    assert.deepEqual(dependency.externalReferences[0].hashes,
        [{ alg: 'SHA-256', content: '34ad0035836e0ee1cf5afebd0682e1719366fd4b44ffe4379ce015dd090514d6' }]);
    assert(!Object.hasOwn(dependency, 'evidence'));
    assert.deepEqual(dependencies, [
        { ref: 'highcharts:example:' + path, dependsOn: [ref] },
        { ref: 'product', dependsOn: ['highcharts:example:' + path] }
    ]);
    assert(components[0].properties.some(property => property.name === 'highcharts:document:reference' &&
        JSON.parse(property.value).componentRef === ref));

    const other = 'examples/other/index.html';
    for (const details of [
        graph(page, '0'.repeat(64)),
        graph({ ...page, sha256: '0'.repeat(64) }),
        graph({ ...page, path: other, references: [{ ...reference, source: other }] }),
        graph({ ...page, references: [{ ...reference, integrity: '' }] }),
        graph({ ...page, references: [{ ...reference, integrity: 'sha512-other' }] }),
        graph({ ...page, references: [{ ...reference, url: 'https://example.test/math.js' }] })
    ]) {
        assert(!details.components.some(component => component['bom-ref'] === ref));
        assert(!details.dependencies.some(edge => edge.dependsOn.includes(ref)));
    }
});

test('records external package versions selected by exact example URLs without assigning SRI', () => {
    const controlsRef = 'pkg:npm/%40highcharts/controls@0.8.0';
    const fontRef = 'pkg:github/fortawesome/font-awesome@v';
    const controls = 'https://cdn.jsdelivr.net/npm/@highcharts/controls@0.8.0';
    const font = 'https://netdna.bootstrapcdn.com/font-awesome/';
    const entries = [
        ['contour-mountain', 'f9bf189f0d3926186e2cf4eb36be68eeb4915e036857ff43989a40cf14f9762b', 'script', controls, controlsRef],
        ['area-race-chart', '3380113ad38597eaa2e5f0488a58ffdbc581d1a2b8ca1f96a0b5d4c13f922d0c', 'stylesheet-import', font + '4.3.0/css/font-awesome.min.css', fontRef + '4.3.0'],
        ['bar-race', '4adb2a5b66efccdfaf6529bed4680146ee0169b1efeb864984f73ad91e973341', 'stylesheet-import', font + '4.3.0/css/font-awesome.min.css', fontRef + '4.3.0'],
        ['combo-meteogram', '347cc10bc3a891b639d9f1fb22f0f09e5cd69ac6f329e51216fe5073156cb7a9', 'stylesheet', font + '4.0.3/css/font-awesome.css', fontRef + '4.0.3'],
        ['html-legend', '1b4d25fe37082b1f68a6dc770785f988ddd19390f5618a3d387ff67f9d0a4920', 'stylesheet', font + '3.2.1/css/font-awesome.css', fontRef + '3.2.1']
    ];
    const pages = entries.map(([slug, digest, kind, url]) => {
        const path = `examples/${slug}/index.html`;
        return {
            path,
            sha256: digest,
            inlineScripts: [],
            references: [{ source: path, kind, status: 'external', scope: 'optional-runtime', reference: url, url }]
        };
    });
    const unverified = {
        ...pages[0],
        path: 'examples/unverified/index.html',
        references: [{ ...pages[0].references[0], source: 'examples/unverified/index.html' }]
    };
    const files = [...pages, unverified].map(page => [page.path, page.sha256]);
    const details = { components: [], dependencies: [] };
    addCoreDocumentGraph(details, { files, pages: [...pages, unverified], stylesheets: [] });
    const external = details.components.filter(component => component.type === 'library');
    assert.equal(external.length, 4);
    for (const component of external) {
        assert.equal(component.scope, 'optional');
        assert(!Object.hasOwn(component, 'evidence'));
        assert(!component.externalReferences[0].hashes);
        assert.deepEqual(component.properties, [
            { name: 'highcharts:external-resource:verification', value: 'versioned-url' }
        ]);
    }
    const graph = new Map(details.dependencies.map(({ ref, dependsOn }) => [ref, dependsOn]));
    for (const [index, page] of pages.entries()) {
        assert.deepEqual(graph.get('highcharts:example:' + page.path), [entries[index][4]]);
    }
    assert(!graph.has('highcharts:example:' + unverified.path));
    assert(graph.get('product').every(ref => ref.startsWith('highcharts:example:')));
});

test('records finite ZIP example URLs only for matching callers, leaving runtime overrides and templates visible', () => {
    const meteogram = 'examples/combo-meteogram/index.html';
    const meteogramDigest = '347cc10bc3a891b639d9f1fb22f0f09e5cd69ac6f329e51216fe5073156cb7a9';
    const violin = 'examples/violin-plot/index.html';
    const violinDigest = '7fc2045eebe3fd9b811835786e8e32eebd2385c240b18fe2473911d7c14f7573';
    const locales = 'examples/i18n/index.html';
    const localesDigest = '54e614c834c4d9621ace99f628cc7a68e32f8c0dc9c53ccc76959c40748c86af';
    const treemap = 'examples/treemap-large-dataset/index.html';
    const treemapDigest = '3eaf35134e474db15eee2eccfa9bb8dd7c2088f2f76b2ac7dd08661c78c2b464';
    function dynamic(source, kind, expression) {
        return {
            source,
            kind,
            expression,
            status: 'dynamic',
            scope: 'optional-runtime',
            script: 1
        };
    }
    const ajax = dynamic(meteogram, 'ajax', 'url');
    const icon = dynamic(meteogram, 'chart-image',
        '\'https://cdn.jsdelivr.net/gh/nrkno/yr-weather-symbols\' +\n' +
        '                            `@8.0.1/dist/svg/${icon}.svg`');
    const references = [ajax, icon];
    assert.equal(pinnedExampleReferences(meteogram, '0'.repeat(64), references), references);
    assert.equal(pinnedExampleReferences('examples/fake/index.html', meteogramDigest, references), references);
    const changedExpression = { ...ajax, expression: 'otherUrl' };
    assert.deepEqual(pinnedExampleReferences(meteogram, meteogramDigest, [changedExpression]), [changedExpression]);
    const changedScript = { ...ajax, script: 2 };
    assert.deepEqual(pinnedExampleReferences(meteogram, meteogramDigest, [changedScript]), [changedScript]);

    const [defaultRoute, override, image] = pinnedExampleReferences(meteogram, meteogramDigest, references);
    assert.equal(defaultRoute.status, 'external');
    assert.equal(defaultRoute.resolution, 'default');
    assert.equal(defaultRoute.url, 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=51.50853&lon=-0.12574&altitude=25');
    assert.match(defaultRoute.activation, /location\.hash is empty/u);
    assert.equal(override.status, 'dynamic');
    assert.match(override.activation, /overrides/u);
    assert.equal(image.status, 'dynamic');
    assert.equal(image.urlTemplate, 'https://cdn.jsdelivr.net/gh/nrkno/yr-weather-symbols@8.0.1/dist/svg/{icon}.svg');
    assert(!image.url);

    const [violinRoute, ...surplus] = pinnedExampleReferences(violin, violinDigest, [dynamic(violin, 'fetch', 'dataURL')]);
    assert.deepEqual(surplus, []);
    assert.equal(violinRoute.resolution, 'inline-constant');
    assert.match(violinRoute.url, /highcharts@ef9afb0d0\/samples\/data\/olympic-female-heights-2024\.csv$/u);
    const treemapRoutes = pinnedExampleReferences(treemap, treemapDigest, [dynamic(treemap, 'fetch', 'url')]);
    assert.deepEqual(treemapRoutes.map(({ url }) => /@([a-z0-9]+)\//u.exec(url)[1]), ['67dd99e', '9f63bc5']);
    const localeRoutes = pinnedExampleReferences(locales, localesDigest, [dynamic(locales, 'fetch', 'src')]);
    assert.deepEqual(localeRoutes.filter(({ status }) => status === 'external').map(({ url }) => url),
        ['zh-CN', 'lang', 'fr-FR', 'nb-NO'].map(locale => 'https://code.highcharts.com/i18n/' + locale + '.json'));
    assert.equal(localeRoutes.at(-1).status, 'dynamic');
    const liveData = 'examples/live-data/index.html';
    const [initialCsv, editedCsv] = pinnedExampleReferences(liveData,
        'a80f43c247785888f2c42eb17845727a9f6bef7188cbe968fe2c6d1327df39f5',
        [dynamic(liveData, 'csv-source', 'urlInput.value')]);
    assert.equal(initialCsv.url, 'https://demo-live-data.highcharts.com/time-data.csv');
    assert.equal(initialCsv.resolution, 'default');
    assert.equal(editedCsv.expression, 'urlInput.value');
    assert.equal(editedCsv.status, 'dynamic');
    assert(!editedCsv.url);
    const timeline = 'examples/combo-timeline/index.html';
    const [photo] = pinnedExampleReferences(timeline, 'fc0aa88b260a0f24aad4e2e788bcb6c0ee5e2720230d562ddbc84c36c989521f', [
        dynamic(timeline, 'chart-image', '\'https://www.highcharts.com/images/employees2014/\' +\n' +
            '                            point.image +\n                            \'.jpg\'')
    ]);
    assert.equal(photo.status, 'dynamic');
    assert.equal(photo.urlTemplate, 'https://www.highcharts.com/images/employees2014/{point.image}.jpg');
    assert(!photo.url);

    const details = { components: [], dependencies: [] };
    const files = [[meteogram, meteogramDigest]];
    addCoreDocumentGraph(details, {
        files,
        pages: [{
            path: meteogram,
            sha256: meteogramDigest,
            inlineScripts: [],
            references: [defaultRoute, override, image]
        }],
        stylesheets: []
    });
    const [page] = details.components;
    assert.equal(details.components.length, 1);
    assert.deepEqual(page.externalReferences.map(({ url }) => url), [defaultRoute.url]);
    assert(page.externalReferences.every(reference => !Object.hasOwn(reference, 'hashes')));
    assert.deepEqual(page.evidence.occurrences, [{ location: meteogram }]);
    assert.deepEqual(details.dependencies, [{ ref: 'product', dependsOn: [page['bom-ref']] }]);
    assert(!page.properties.some(({ value }) => value.includes('\"componentRef\"')));
});
