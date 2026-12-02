/*
 * Copyright (C) Highsoft AS
 */

import { createRequire } from 'node:module';
import { posix } from 'node:path';
import { parseSync } from '@swc/core';
import { isPackagePath } from './npm-archive.mjs';

const modulePath = /^(?:es5\/)?(?:es-modules|esm)\/.+\.js$/u;
const digestProperty = 'highcharts:packed-esm:sha256';
const require = createRequire(import.meta.url);

function declarationReferences(path, source) {
    const ts = require('typescript');
    const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    if (file.parseDiagnostics.length) {
        return { error: 'Could not parse the shipped declaration.' };
    }
    const references = [];
    function record(node, kind = 'import') {
        if (node && ts.isStringLiteral(node)) {
            references.push({ specifier: node.text, kind });
        }
    }
    function visit(node) {
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
            record(node.moduleSpecifier);
        } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
            record(node.argument.literal);
        } else if (ts.isExternalModuleReference(node)) {
            record(node.expression);
        } else if (ts.isModuleDeclaration(node) && ts.isExternalModuleAugmentation(node)) {
            record(node.name, 'augmentation');
        }
        ts.forEachChild(node, visit);
    }
    visit(file);

    for (const [kind, directives] of [
        ['path-reference', file.referencedFiles],
        ['types-reference', file.typeReferenceDirectives],
        ['lib-reference', file.libReferenceDirectives]
    ]) {
        references.push(...directives.map(directive => ({ specifier: directive.fileName, kind })));
    }
    return { references, dynamic: [] };
}

function readReferences(path, bytes, declaration) {
    const source = bytes.toString('utf8');
    if (!Buffer.from(source).equals(bytes)) {
        return { error: 'Module is not valid UTF-8.' };
    }
    if (declaration) {
        return declarationReferences(path, source);
    }
    let ast;
    try {
        ast = parseSync(source, { syntax: 'ecmascript', isModule: true });
    } catch {
        return { error: 'Could not parse the shipped module.' };
    }
    const references = [];
    const dynamic = [];
    const stack = [ast];
    while (stack.length) {
        const node = stack.pop();
        const type = node.type;
        if (type === 'ImportDeclaration' || type === 'ExportNamedDeclaration' || type === 'ExportAllDeclaration') {
            if (node.source?.type === 'StringLiteral') {
                references.push(node.source.value);
            }
        } else if (type === 'CallExpression' && node.callee.type === 'Import') {
            const span = node.arguments[0]?.expression?.span;
            dynamic.push(span ? bytes.subarray(span.start - 1, span.end - 1).toString('utf8') : null);
        }
        for (const value of Object.values(node).reverse()) {
            if (value && typeof value === 'object') {
                stack.push(value);
            }
        }
    }
    return { references, dynamic };
}

export function observeCoreEsm(prefix = '') {
    const members = new Map();
    return {
        matches(path) {
            const declaration = path.endsWith('.d.ts');
            return path.startsWith(prefix) && (declaration || modulePath.test(path.slice(prefix.length)));
        },
        visit(path, bytes, sha256) {
            const declaration = path.endsWith('.d.ts');
            members.set(path, { declaration, sha256, ...readReferences(path, bytes, declaration) });
        },
        members
    };
}

function targetPath(path, reference, declaration, digests, kind) {
    if (kind === 'lib-reference') {
        return { status: 'compiler-lib' };
    }
    if (kind === 'types-reference' || (kind !== 'path-reference' && !/^\.\.?\//u.test(reference))) {
        return { status: 'external' };
    }
    const target = posix.normalize(posix.join(posix.dirname(path), reference));
    if (posix.isAbsolute(reference) || /[?#%]/u.test(reference) || !isPackagePath(target)) {
        return { status: 'unsupported-path' };
    }
    if (!declaration) {
        return { target, status: digests.has(target) ? 'shipped' : 'missing' };
    }
    const exact = target.endsWith('.d.ts') || (kind === 'path-reference' && posix.extname(target));
    const declarationPath = exact ? target : target.replace(/\.js$/u, '') + '.d.ts';
    const candidates = kind === 'path-reference' ? [declarationPath] : [declarationPath, posix.join(target, 'index.d.ts')];
    for (const candidate of candidates) {
        if (candidate.endsWith('.d.ts') && digests.has(candidate)) {
            return { target: candidate, status: 'shipped' };
        }
    }
    return {
        target: declarationPath,
        status: 'missing-declaration',
        ...(digests.has(target) && { runtimeTarget: target })
    };
}

function addReferenceProperties(component, name, evidence) {
    if (evidence.length) {
        const values = new Set(evidence.map(value => JSON.stringify(value)));
        (component.properties ??= []).push(...Array.from(values, value => ({ name, value })));
    }
}

export function addCoreEsmGraph(details, { files, members, version, prefix = '' }) {
    const digests = new Map(files);
    const components = new Map(details.components.map(component => [component['bom-ref'], component]));
    const graph = new Map(details.dependencies.map(({ ref, dependsOn }) => [ref, new Set(dependsOn)]));
    const root = graph.get('product') ?? new Set();
    const refs = new Map();
    const unavailable = [];
    const dynamic = [];
    const typeReferenceKinds = {};
    const totals = { runtimeFiles: 0, declarationFiles: 0, runtimeReferences: 0, typeReferences: 0, edges: 0 };

    for (const path of [...members.keys()].sort()) {
        const observed = members.get(path);
        const name = path.slice(prefix.length);
        const ref = 'highcharts:module:' + name;
        const component = components.get(ref);
        const packed = component?.properties?.find(property => property.name === digestProperty);
        const { sha256 } = observed;
        if (!/^[a-f0-9]{64}$/u.test(sha256) || sha256 !== digests.get(path) || (packed && packed.value !== sha256) || observed.error) {
            unavailable.push({ path, reason: observed.error ?? 'Module bytes disagree with archive evidence.' });
            continue;
        }
        const occurrences = component?.evidence?.occurrences ?? [];
        if (!occurrences.some(({ location }) => location === path)) {
            occurrences.push({ location: path });
        }
        components.set(ref, {
            ...(component ?? { type: 'file', 'bom-ref': ref, name, version }),
            ...(observed.declaration && {
                properties: [
                    ...(component?.properties ?? []), { name: 'highcharts:module:purpose', value: 'type' }
                ]
            }),
            hashes: [{ alg: 'SHA-256', content: sha256 }],
            evidence: { ...component?.evidence, occurrences }
        });
        refs.set(path, ref);
        root.add(ref);
    }
    if (root.size) {
        graph.set('product', root);
    }

    for (const [path, ref] of refs) {
        const { declaration, references, dynamic: expressions } = members.get(path);
        ++totals[declaration ? 'declarationFiles' : 'runtimeFiles'];
        const conditional = expressions.map(expression => ({ expression, status: 'conditional' }));
        const unresolved = [];
        dynamic.push(...conditional.map(evidence => ({ path, ...evidence })));
        const dependsOn = graph.get(ref) ?? new Set();
        const resolved = new Set();
        for (const source of references) {
            const { specifier: reference, kind } = declaration ? source : { specifier: source };
            if (kind) {
                typeReferenceKinds[kind] = (typeReferenceKinds[kind] ?? 0) + 1;
            }
            const evidence = targetPath(path, reference, declaration, digests, kind);
            const targetRef = refs.get(evidence.target);
            if (targetRef) {
                ++totals[declaration ? 'typeReferences' : 'runtimeReferences'];
                resolved.add(targetRef);
                dependsOn.add(targetRef);
            } else {
                unresolved.push({
                    reference,
                    ...(kind && { kind }),
                    ...evidence,
                    status: evidence.status === 'shipped' ? 'unverified-target' : evidence.status
                });
            }
        }
        totals.edges += resolved.size;
        // Preserve proven leaves. A syntax-only node with unresolved references
        // or runtime expressions has unknown outgoing dependency closure.
        if (dependsOn.size || (!unresolved.length && !conditional.length)) {
            graph.set(ref, dependsOn);
        }
        unavailable.push(...unresolved.map(evidence => ({ path, ...evidence })));
        const component = components.get(ref);
        addReferenceProperties(component, 'highcharts:module:dynamic-import', conditional);
        addReferenceProperties(component, 'highcharts:module:unresolved-reference', unresolved);
    }
    details.components = [...components.values()];
    details.dependencies = [...graph].map(([ref, dependsOn]) => ({ ref, dependsOn: [...dependsOn] }));
    details.esmDependencyEvidence = { totals, unavailable, dynamic, typeReferenceKinds };
}
