/*
 * Copyright (C) Highsoft AS
 */

// eslint-disable-next-line node/no-unpublished-import
import { parseSync } from '@swc/core';
import { observeCoreEsm } from './core-esm-graph.mjs';

// This family of Webpack wrappers puts the loader bridge before the factory
// body. Bound the parse to that bridge and release buffers after observing it.
const entryMember = /^(?:es5\/)?(?:(?:i18n|indicators|modules|themes)\/)?[^/]+\.js$/u;
const bridge = /^(?:\s|!|\(|\/\/[^\r\n]*[\r\n]|\/\*[\s\S]*?\*\/)*(?<source>function(?:\s+webpackUniversalModuleDefinition)?\s*\([^)]*\)\s*\{[\s\S]*?\})(?=\s*\)?\(\s*(?:typeof window|["']u["']\s*<\s*typeof window))/u;

function expression(node) {
    while (node?.type === 'ExpressionStatement' || node?.type === 'ParenthesisExpression') {
        node = node.expression;
    }
    return node;
}

function identifier(node, value) {
    return node?.type === 'Identifier' && node.value === value;
}

function memberPath(node) {
    if (node?.type === 'Identifier') {
        return [node.value];
    }
    if (node?.type === 'MemberExpression') {
        const parent = memberPath(node.object);
        const key = node.property.type === 'Identifier' ? node.property.value :
            node.property.expression?.type === 'StringLiteral' ? node.property.expression.value : null;
        if (parent && key !== null) {
            return [...parent, key];
        }
    }
    return null;
}

function isMember(node, first, second) {
    const path = memberPath(node);
    return path?.length === 2 && path[0] === first && path[1] === second;
}

function typeGuard(node, name, kind) {
    if (node?.type !== 'BinaryExpression' || !['==', '==='].includes(node.operator)) {
        return false;
    }
    const [check, literal] = node.left.type === 'StringLiteral' ? [node.right, node.left] : [node.left, node.right];
    return check.type === 'UnaryExpression' && check.operator === 'typeof' &&
        identifier(check.argument, name) && literal.type === 'StringLiteral' && literal.value === kind;
}

function conditional(node) {
    return node?.type === 'IfStatement' || node?.type === 'ConditionalExpression';
}

function factoryBindings(node, root, factory) {
    const stack = [expression(node)];
    const paths = [];
    const modules = [];
    let calls = 0;
    while (stack.length) {
        const value = expression(stack.pop());
        if (value?.type === 'SequenceExpression') {
            stack.push(...value.expressions.toReversed());
        } else if (value?.type === 'AssignmentExpression') {
            stack.push(value.right);
        } else if (value?.type === 'CallExpression' && identifier(value.callee, factory)) {
            ++calls;
            for (const { expression: argument, spread } of value.arguments) {
                const path = !spread && memberPath(argument);
                if (path && path.length > 1 && path[0] === root) {
                    paths.push(path.slice(1));
                    continue;
                }
                let required = argument;
                while (required.type === 'MemberExpression') {
                    required = required.object;
                }
                const specifier = required.arguments?.[0]?.expression;
                if (!spread && required.type === 'CallExpression' && identifier(required.callee, 'require') &&
                    required.arguments.length === 1 && !required.arguments[0].spread && specifier?.type === 'StringLiteral') {
                    modules.push(specifier.value);
                    continue;
                }
                return null;
            }
        }
    }
    return calls === 1 ? { paths, modules: [...new Set(modules)] } : null;
}

function readBridge(bytes) {
    const match = bridge.exec(bytes.subarray(0, 16 * 1024).toString('utf8'));
    if (!match) {
        return { error: 'Expected a leading Highcharts Webpack UMD bridge.' };
    }
    let wrapper;
    try {
        const { body } = parseSync('(' + match.groups.source + ')', { syntax: 'ecmascript', isModule: false });
        wrapper = body[0]?.expression?.expression;
    } catch {
        return { error: 'Could not parse the UMD bridge.' };
    }

    if (wrapper?.type !== 'FunctionExpression' || wrapper.params.length !== 2 ||
        wrapper.params.some(({ pat }) => pat.type !== 'Identifier' || ['require', 'define', 'exports', 'module'].includes(pat.value))) {
        return { error: 'Unsupported UMD bridge parameters.' };
    }
    const [root, factory] = wrapper.params.map(parameter => parameter.pat.value);
    const commonjs = expression(wrapper.body.stmts[0]);
    const amd = commonjs?.alternate;
    const exports = amd?.alternate;
    if (root === factory ||
        wrapper.body.stmts.length !== 1 || !conditional(commonjs) || !conditional(amd) || !conditional(exports) ||
        commonjs.test.operator !== '&&' || !typeGuard(commonjs.test.left, 'exports', 'object') ||
        !typeGuard(commonjs.test.right, 'module', 'object') ||
        amd.test.operator !== '&&' || !typeGuard(amd.test.left, 'define', 'function') || !isMember(amd.test.right, 'define', 'amd') ||
        !typeGuard(exports.test, 'exports', 'object')) {
        return { error: 'Unsupported UMD branch conditions.' };
    }

    const call = expression(amd.consequent);
    const [id, list] = call.arguments ?? [];
    if (call.type !== 'CallExpression' || !identifier(call.callee, 'define') || call.arguments.length !== 3 ||
        id?.spread || id?.expression.type !== 'StringLiteral' || list?.spread || list?.expression.type !== 'ArrayExpression' ||
        !list.expression.elements.every(item => item && !item.spread && item.expression.type === 'StringLiteral')) {
        return { error: 'Unsupported AMD registration.' };
    }

    const commonjsBindings = factoryBindings(commonjs.consequent, root, factory);
    const exportsBindings = factoryBindings(exports.consequent, root, factory);
    const browserBindings = factoryBindings(exports.alternate, root, factory);
    if (!commonjsBindings || !exportsBindings || !browserBindings) {
        return { error: 'Unsupported UMD factory arguments.' };
    }
    return {
        amd: { name: id.expression.value, dependencies: [...new Set(list.expression.elements.map(item => item.expression.value))] },
        commonjs: commonjsBindings,
        exports: exportsBindings,
        browser: browserBindings
    };
}

export function observeCoreUmd(prefix = '') {
    const members = new Map();
    return {
        matches(path) {
            return path.startsWith(prefix) && entryMember.test(path.slice(prefix.length));
        },
        visit(path, bytes, sha256) {
            members.set(path, { sha256, ...readBridge(bytes) });
        },
        members
    };
}

export function observeCoreModuleGraphs(prefix = '') {
    const esm = observeCoreEsm(prefix);
    const umd = observeCoreUmd(prefix);
    return {
        matches: path => esm.matches(path) || umd.matches(path),
        visit(path, bytes, sha256) {
            (esm.matches(path) ? esm : umd).visit(path, bytes, sha256);
        },
        esmMembers: esm.members,
        umdMembers: umd.members
    };
}

function layout(path, prefix) {
    return path.slice(prefix.length).startsWith('es5/') ? 'es5' : 'modern';
}

export function addCoreUmdGraph(details, { files, members, version, prefix = '' }) {
    const digests = new Map(files);
    const components = new Map(details.components.map(component => [component['bom-ref'], component]));
    const graph = new Map(details.dependencies.map(({ ref, dependsOn }) => [ref, new Set(dependsOn)]));
    const root = graph.get('product') ?? new Set();
    const providers = new Map();
    const requirements = new Map();
    const verified = new Map();
    const entries = [];
    const unavailable = [];
    const pairDifferences = [];
    const totals = { files: 0, pairs: 0, matchedPairs: 0, amdReferences: 0, amdEdges: 0, directRequires: 0 };

    for (const [path, { sha256, error, ...wrapper }] of [...members].sort(([a], [b]) => (a < b ? -1 : Number(a > b)))) {
        const name = path.slice(prefix.length);
        const ref = 'highcharts:module:' + name;
        const existing = components.get(ref);
        if (error || !/^[a-f0-9]{64}$/u.test(sha256) || sha256 !== digests.get(path) ||
            (existing?.hashes && !existing.hashes.some(({ alg, content }) => alg === 'SHA-256' && content === sha256))) {
            unavailable.push({ path, reason: error ?? 'Wrapper bytes disagree with archive evidence.' });
            continue;
        }
        if (!existing) {
            components.set(ref, {
                type: 'file',
                'bom-ref': ref,
                name,
                version,
                hashes: [{ alg: 'SHA-256', content: sha256 }],
                evidence: { occurrences: [{ location: path }] }
            });
        }
        verified.set(path, wrapper);
        root.add(ref);
        const artifact = { path, sha256, ...wrapper };
        entries.push(artifact);
        const key = JSON.stringify([layout(path, prefix), wrapper.amd.name]);
        const sameLayout = providers.get(key) ?? [];
        sameLayout.push({ path, sha256, ref });
        providers.set(key, sameLayout);
    }

    for (const { path, amd, commonjs, exports, browser } of entries) {
        const ref = 'highcharts:module:' + path.slice(prefix.length);
        ++totals.files;
        const combinedRequires = new Set([...commonjs.modules, ...exports.modules, ...browser.modules]);
        totals.directRequires += combinedRequires.size;
        for (const reference of combinedRequires) {
            unavailable.push({ path, reference, reason: 'Direct require needs evidence for the consumer module resolution.' });
        }
        for (const specifier of amd.dependencies) {
            ++totals.amdReferences;
            const target = 'highcharts:amd:' + specifier;
            const required = requirements.get(specifier) ?? { target, occurrences: [], layouts: new Set() };
            required.layouts.add(layout(path, prefix));
            required.occurrences.push({ location: path, symbol: specifier });
            requirements.set(specifier, required);
            const dependsOn = graph.get(ref) ?? new Set();
            if (!dependsOn.has(target)) {
                dependsOn.add(target);
                ++totals.amdEdges;
            }
            graph.set(ref, dependsOn);
        }
        if (path.endsWith('.src.js')) {
            const minified = path.replace(/\.src\.js$/u, '.js');
            const sibling = verified.get(minified);
            if (sibling) {
                ++totals.pairs;
                if (JSON.stringify(verified.get(path)) === JSON.stringify(sibling)) {
                    ++totals.matchedPairs;
                } else {
                    pairDifferences.push({ source: path, minified, reason: 'Archive wrappers have different runtime bindings.' });
                }
            } else {
                pairDifferences.push({ source: path, minified, reason: 'No verified minified wrapper.' });
            }
        }
    }

    const amdModules = [];
    for (const [specifier, { target, occurrences, layouts }] of requirements) {
        const resolution = [...layouts].sort().map(name => ({
            layout: name,
            status: 'loader-selected',
            providers: providers.get(JSON.stringify([name, specifier])) ?? []
        }));
        amdModules.push({ specifier, ref: target, resolution });
        components.set(target, {
            type: 'library',
            'bom-ref': target,
            name: specifier,
            scope: 'optional',
            description: 'AMD module identifier required when the shipped UMD wrapper selects its AMD branch.',
            properties: [{ name: 'highcharts:umd-amd:resolution', value: JSON.stringify(resolution) }],
            evidence: { occurrences }
        });
    }
    if (root.size) {
        graph.set('product', root);
    }
    details.components = [...components.values()];
    details.dependencies = [...graph].map(([ref, dependsOn]) => ({ ref, dependsOn: [...dependsOn] }));
    details.umdDependencyEvidence = { totals, entries, amdModules, unavailable, pairDifferences };
}
