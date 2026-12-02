/*
 * Copyright (C) Highsoft AS
 */

import { createHash } from 'node:crypto';
import { parseSync } from '@swc/core';
import { JSDOM, VirtualConsole } from 'jsdom';

const archiveRoot = new URL('https://example.invalid/archive/');
const scriptMime = /^(?:(?:application|text)\/(?:x-)?(?:java|ecma)script|text\/(?:javascript1\.[0-5]|jscript|livescript))$/u;
const easingPage = 'examples/gauge-clock/index.html';
const easingPageSha256 = '221f2ccc15f9c02a7cb72a99e13f0cb162f10be902c7718a9cdcdc89a8de8d68';
const easingRevision = '4f5e7edbde7f7200a1baf08e357377896c0d207e';
const easingSource = `https://github.com/danro/easing-js/blob/${easingRevision}/`;
const easingAssignmentSha256 = '42cac603ea4bcc86ea5619a515bb30f85ebda802d6682bf0fa019a50b95fb6c8';
const cssString = String.raw`(?:"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*')`;
const cssUrl = String.raw`\burl\(\s*(?:${cssString}|[^)]*)\s*\)`;
const cssTokens = new RegExp(String.raw`/\*[\s\S]*?\*/|@import\s*(${cssUrl}|${cssString})|(${cssUrl})|${cssString}`, 'giu');

function sha256(data) {
    return createHash('sha256').update(data).digest('hex');
}

function isExamplePage(path) {
    return path === 'index.html' || (path.startsWith('examples/') && path.endsWith('.html'));
}

export function publishedCoreExampleMember(path) {
    return isExamplePage(path) || path.endsWith('.css');
}

function archiveUrl(path) {
    return new URL(path.split('/').map(encodeURIComponent).join('/'), archiveRoot);
}

function referenceEvidence(reference, base, digests, kind) {
    try {
        const url = new URL(reference, base);
        if (kind === 'css-asset' && url.protocol === 'data:') {
            return { status: 'embedded-data' };
        }
        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
            return { status: 'unsupported-scheme' };
        }
        if (url.origin !== archiveRoot.origin) {
            return { status: 'external', url: url.href };
        }
        if (!url.pathname.startsWith(archiveRoot.pathname)) {
            return { status: 'outside-archive' };
        }
        const target = decodeURIComponent(url.pathname.slice(archiveRoot.pathname.length));
        const digest = digests.get(target);
        return digest ? { status: 'shipped', target, sha256: digest } : { status: 'missing', target };
    } catch {
        return { status: 'invalid' };
    }
}

function cssUrls(value) {
    return Array.from(value.matchAll(/\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/giu),
        match => match[1] ?? match[2] ?? match[3]).filter(url => !url.startsWith('#'));
}

function inspectStylesheet(text) {
    const imports = [];
    const assets = [];
    // Capture literal dependency tokens even in CSS with modern rules that
    // the DOM parser does not implement. Skip comments and other strings.
    for (const [, imported, asset] of text.matchAll(cssTokens)) {
        if (imported) {
            imports.push(...(/^["']/u.test(imported) ? [imported.slice(1, -1)] : cssUrls(imported)));
        } else if (asset) {
            assets.push(...cssUrls(asset));
        }
    }
    return { imports, assets };
}

function *scriptNodes(ast) {
    const stack = [ast];
    while (stack.length) {
        const node = stack.pop();
        if (node.type) {
            yield node;
        }
        for (const value of Object.values(node).reverse()) {
            if (value && typeof value === 'object') {
                stack.push(value);
            }
        }
    }
}

function stringValue(node) {
    if (node?.type === 'StringLiteral') {
        return node.value;
    }
    if (node?.type === 'TemplateLiteral' && !node.expressions.length) {
        return node.quasis[0].cooked;
    }
    if (node?.type === 'BinaryExpression' && node.operator === '+') {
        const left = stringValue(node.left);
        const right = stringValue(node.right);
        if (left !== null && right !== null) {
            return left + right;
        }
    }
    return null;
}

function inspectScript(text, type, record) {
    let ast;
    try {
        ast = parseSync(text, { syntax: 'ecmascript', isModule: type === 'module' });
    } catch (error) {
        const [message] = error.message.trim().split('\n');
        const location = /-\[(\d+):\d+\]/u.exec(error.message) ?? /\n\s*(\d+) \|/u.exec(error.message);
        const line = Number(location?.[1]);
        return { message: message.replace(/^x /u, ''), ...(Number.isFinite(line) && { line }) };
    }
    for (const node of scriptNodes(ast)) {
        if (node.type === 'KeyValueProperty') {
            const property = node.key.value;
            if (property === 'csvURL') {
                record('csv-source', node.value);
            } else if ((property === 'plotBackgroundImage' || property === 'image') && node.value.type !== 'NullLiteral') {
                record('chart-image', node.value);
            } else if (property === 'symbol') {
                for (const url of cssUrls(stringValue(node.value) ?? '')) {
                    record('chart-image', node.value, url);
                }
            }
        } else if (node.type === 'CallExpression') {
            const { callee, arguments: [firstArgument] } = node;
            const argument = firstArgument?.expression;
            if (callee.value === 'fetch' || (callee.property?.value === 'fetch' &&
                ['window', 'globalThis'].includes(callee.object?.value))) {
                record('fetch', argument);
            } else if (callee.object?.value === 'Highcharts' && callee.property?.value === 'ajax') {
                const url = argument?.properties?.find(candidate => candidate.key?.value === 'url' ||
                    (candidate.type === 'Identifier' && candidate.value === 'url'));
                record('ajax', url?.type === 'Identifier' ? url : url?.value ?? argument);
            } else if (callee.property?.value === 'image' &&
                (callee.object?.value === 'renderer' || callee.object?.property?.value === 'renderer')) {
                record('chart-image', argument);
            }
        }
    }
    return null;
}

function inspectExample(path, bytes, digests, members) {
    const url = archiveUrl(path);
    // The default parser disables script execution and subresource loading.
    const { window } = new JSDOM(bytes.toString('utf8'), { url, virtualConsole: new VirtualConsole() });
    const { document } = window;
    const references = [];
    const inlineScripts = [];
    const visitedStylesheets = new Set();

    function recordReference(kind, value, source, base, extra = {}) {
        const reference = value.trim();
        if (reference) {
            const evidence = referenceEvidence(reference, base, digests, kind);
            references.push({ kind, source, reference, scope: 'optional-runtime', ...evidence, ...extra });
        }
    }

    try {
        for (const script of document.querySelectorAll('script')) {
            const type = script.type.trim().toLowerCase();
            if (type && type !== 'module' && !scriptMime.test(type)) {
                continue;
            }
            if (script.hasAttribute('src')) {
                recordReference('script', script.getAttribute('src'), path, document.baseURI);
            } else if (script.textContent.trim()) {
                const text = script.textContent;
                const scriptBytes = Buffer.from(text);
                const inlineScript = {
                    type: type === 'module' ? 'module' : 'classic',
                    scope: 'shipped',
                    sha256: sha256(text),
                    bytes: Buffer.byteLength(text)
                };
                const scriptNumber = inlineScripts.push(inlineScript);
                const parseError = inspectScript(text, type, (kind, expression, target = stringValue(expression)) => {
                    const span = expression?.span;
                    const extra = { script: scriptNumber, expression: span ? scriptBytes.subarray(span.start - 1, span.end - 1).toString('utf8') : null };
                    if (typeof target === 'string') {
                        recordReference(kind, target, path, document.baseURI, extra);
                    } else {
                        references.push({ kind, source: path, scope: 'optional-runtime', status: 'dynamic', ...extra });
                    }
                });
                if (parseError) {
                    inlineScript.parseError = parseError;
                }
            }
        }
        for (const link of document.querySelectorAll('link[href]')) {
            if (link.rel.toLowerCase().split(/\s+/u).includes('stylesheet')) {
                recordReference('stylesheet', link.getAttribute('href'), path, document.baseURI);
            }
        }
        for (const style of document.querySelectorAll('style')) {
            const { imports, assets } = inspectStylesheet(style.textContent);
            for (const imported of imports) {
                recordReference('stylesheet-import', imported, path, document.baseURI);
            }
            for (const asset of assets) {
                recordReference('css-asset', asset, path, document.baseURI);
            }
        }
        for (const element of document.querySelectorAll('[style]')) {
            for (const asset of inspectStylesheet(element.getAttribute('style')).assets) {
                recordReference('css-asset', asset, path, document.baseURI);
            }
        }
        // Newly recorded imports are visited by this loop as well.
        for (const { kind, status, target } of references) {
            if (!kind.startsWith('stylesheet') || status !== 'shipped' || !target.endsWith('.css') || visitedStylesheets.has(target)) {
                continue;
            }
            visitedStylesheets.add(target);
            const { imports, assets } = inspectStylesheet(members.get(target).toString('utf8'));
            for (const imported of imports) {
                recordReference('stylesheet-import', imported, target, archiveUrl(target));
            }
            for (const asset of assets) {
                recordReference('css-asset', asset, target, archiveUrl(target));
            }
        }
        return { path, sha256: digests.get(path), inlineScripts, references };
    } finally {
        window.close();
    }
}

function inspectArchiveStylesheets(files, digests, members) {
    return files.filter(([path]) => path.endsWith('.css')).map(([path, digest]) => {
        const { imports, assets } = inspectStylesheet(members.get(path).toString('utf8'));
        const base = archiveUrl(path);
        const references = [
            ...imports.map(reference => ({ kind: 'stylesheet-import', reference })),
            ...assets.map(reference => ({ kind: 'css-asset', reference }))
        ].map(({ kind, reference }) => ({
            kind, reference, scope: 'optional-runtime', ...referenceEvidence(reference, base, digests, kind)
        }));
        return { path, sha256: digest, references };
    });
}

function easingComponent(page) {
    return {
        type: 'library',
        'bom-ref': 'highcharts:copied-source:easing-js:easeOutBounce',
        name: 'easing.js easeOutBounce adaptation',
        scope: 'optional',
        description: 'The shipped clock example adapts the easing.js comparison and return expressions.',
        licenses: [{ license: { id: 'MIT' } }, { license: { id: 'BSD-3-Clause', url: easingSource + 'LICENSE' } }],
        externalReferences: [{
            type: 'vcs',
            url: easingSource + 'easing.js',
            hashes: [{ alg: 'SHA-256', content: 'e1b9f24433bb20ec76844c882a20494cc260323af69220c8d962cd33f22afb9c' }]
        }],
        properties: [{ name: 'highcharts:copied-source:assignment-sha256', value: easingAssignmentSha256 }],
        evidence: { occurrences: [{ location: page.path }] }
    };
}

export function analyzePublishedCoreExamples({ files, members }) {
    const digests = new Map(files);
    const pages = [];
    const components = [];
    const pageRefs = [];
    const dependencies = [];
    const totals = { pages: 0, inlineScripts: 0, shippedReferences: 0, externalReferences: 0, unresolvedReferences: 0 };
    for (const [path] of files) {
        if (!isExamplePage(path)) {
            continue;
        }
        const page = inspectExample(path, members.get(path), digests, members);
        pages.push(page);
        ++totals.pages;
        totals.inlineScripts += page.inlineScripts.length;
        for (const { status } of page.references) {
            totals.shippedReferences += Number(status === 'shipped');
            totals.externalReferences += Number(status === 'external');
            totals.unresolvedReferences += Number(status !== 'shipped' && status !== 'external' && status !== 'embedded-data');
        }
        if (page.inlineScripts.length) {
            const ref = 'highcharts:example:' + path;
            pageRefs.push(ref);
            components.push({
                type: 'file',
                'bom-ref': ref,
                name: path,
                scope: 'optional',
                description: 'Shipped HTML containing inline example script declarations.',
                hashes: [{ alg: 'SHA-256', content: page.sha256 }],
                evidence: { occurrences: [{ location: path }] }
            });
            if (path === easingPage && page.sha256 === easingPageSha256) {
                const easing = easingComponent(page);
                components.push(easing);
                dependencies.push({ ref, dependsOn: [easing['bom-ref']] }, { ref: easing['bom-ref'], dependsOn: [] });
            }
        }
    }
    return {
        components,
        dependencies: pageRefs.length ? [{ ref: 'product', dependsOn: pageRefs }, ...dependencies] : [],
        summary: { totals, pages, stylesheets: inspectArchiveStylesheets(files, digests, members) }
    };
}
