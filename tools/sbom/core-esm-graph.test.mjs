/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buffer } from 'node:stream/consumers';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import tar from 'tar-stream';
import { addCoreEsmGraph, observeCoreEsm } from './core-esm-graph.mjs';
import { inspectNpmTar } from './npm-archive.mjs';

function digest(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

function moduleGraph(sources, { prefix = '', changes = [] } = {}) {
    const observer = observeCoreEsm(prefix);
    const files = new Map();
    for (const [path, source] of Object.entries(sources)) {
        const bytes = Buffer.from(source);
        const sha256 = digest(bytes);
        files.set(path, sha256);
        if (observer.matches(path)) {
            observer.visit(path, bytes, sha256);
        }
    }
    for (const [path, replacement] of changes) {
        files.set(path, digest(replacement));
    }
    const details = { components: [], dependencies: [] };
    addCoreEsmGraph(details, { files, members: observer.members, prefix, version: '13.1.1' });
    return details;
}

test('attaches only observed archive paths and separates emitted declarations and conditional runtime expressions', () => {
    const source = 'es-modules/chart.js';
    const declarations = 'esm/chart.d.ts';
    const { components, dependencies, esmDependencyEvidence } = moduleGraph({
        [source]: 'import "./leaf.js"; export { leaf } from "./leaf.js"; const icon = "🧪"; import(`${icon}.js`);',
        'es-modules/leaf.js': 'export const leaf = 1;',
        [declarations]: 'export * from "../options/leaf.js"; export type X = import("../options/other").X;',
        'options/leaf.d.ts': 'export declare const leaf: number;',
        'options/other.d.ts': 'export type X = string;',
        'highcharts.js': 'import "imagined-package";'
    });
    const refs = new Map(components.map(component => [component.name, component['bom-ref']]));
    const graph = new Map(dependencies.map(({ ref, dependsOn }) => [ref, dependsOn]));
    assert.equal(components.length, 5);
    assert.deepEqual(graph.get(refs.get(source)), [refs.get('es-modules/leaf.js')]);
    assert.deepEqual(graph.get(refs.get(declarations)), [refs.get('options/leaf.d.ts'), refs.get('options/other.d.ts')]);
    assert.deepEqual(graph.get(refs.get('options/leaf.d.ts')), []);
    assert.deepEqual(components.find(component => component.name === declarations).properties,
        [{ name: 'highcharts:module:purpose', value: 'type' }]);
    assert.deepEqual(esmDependencyEvidence.totals, {
        runtimeFiles: 2, declarationFiles: 3, runtimeReferences: 2, typeReferences: 2, edges: 3
    });
    assert.deepEqual(esmDependencyEvidence.dynamic, [{ path: source, expression: '`${icon}.js`', status: 'conditional' }]);
    assert.deepEqual(components.find(component => component.name === source).properties, [{
        name: 'highcharts:module:dynamic-import',
        value: JSON.stringify({ expression: '`${icon}.js`', status: 'conditional' })
    }]);
    assert.deepEqual(esmDependencyEvidence.unavailable, []);
    assert(components.every(component => component.evidence.occurrences.length === 1));
});

test('withholds stale and malformed nodes and records unresolved archive dependencies', () => {
    const entry = 'code/es-modules/main.js';
    const stale = 'code/es-modules/stale.js';
    const broken = 'code/es-modules/broken.js';
    const details = moduleGraph({
        [entry]: 'import "./stale.js"; import "./broken.js"; import "./missing.js"; import "external";',
        [stale]: 'export const stale = true;',
        [broken]: 'export const = ;'
    }, { prefix: 'code/', changes: [[stale, 'export const stale = false;']] });
    assert.deepEqual(details.components.map(component => component.name), ['es-modules/main.js']);
    assert.deepEqual(details.components[0].evidence.occurrences, [{ location: entry }]);
    assert.deepEqual(details.dependencies, [{ ref: 'product', dependsOn: ['highcharts:module:es-modules/main.js'] }]);
    assert.deepEqual(details.esmDependencyEvidence.unavailable, [
        { path: broken, reason: 'Could not parse the shipped module.' },
        { path: stale, reason: 'Module bytes disagree with archive evidence.' },
        { path: entry, reference: './stale.js', target: stale, status: 'unverified-target' },
        { path: entry, reference: './broken.js', target: broken, status: 'unverified-target' },
        { path: entry, reference: './missing.js', target: 'code/es-modules/missing.js', status: 'missing' },
        { path: entry, reference: 'external', status: 'external' }
    ]);
    assert.deepEqual(details.components[0].properties, details.esmDependencyEvidence.unavailable
        .slice(2).map(({ path, ...value }) => {
            assert.equal(path, entry);
            return { name: 'highcharts:module:unresolved-reference', value: JSON.stringify(value) };
        }));
});

test('uses TypeScript augmentation and top-of-file reference semantics for declaration edges', () => {
    const entry = 'types/main.d.ts';
    const ambient = 'types/ambient.d.ts';
    const details = moduleGraph({
        [entry]: `/// <reference path="direct.d.ts" />
/// <reference path="direct.js" />
/// <reference types="external-types" />
/// <reference lib="dom" />
export * from './shared';
declare module './shared' { interface Shared {} }
declare module './augmented' { interface Augmented {} }
declare module './unavailable' { interface Unavailable {} }
/// <reference path="ignored.d.ts" />`,
        [ambient]: 'declare module "ambient-only" { export const sample: string; }',
        'types/shared.d.ts': 'export interface Shared {}',
        'types/augmented.d.ts': 'export interface Augmented {}',
        'types/direct.d.ts': 'export interface Direct {}',
        'types/direct.js': 'export const Direct = 1;'
    });
    const refs = new Map(details.components.map(component => [component.name, component['bom-ref']]));
    const graph = new Map(details.dependencies.map(({ ref, dependsOn }) => [ref, dependsOn]));
    assert.deepEqual(graph.get(refs.get(entry)), ['types/shared.d.ts', 'types/augmented.d.ts', 'types/direct.d.ts']
        .map(path => refs.get(path)));
    assert.deepEqual(graph.get(refs.get(ambient)), []);
    assert.equal(details.esmDependencyEvidence.totals.typeReferences, 4);
    assert.equal(details.esmDependencyEvidence.totals.edges, 3);
    assert.deepEqual(details.esmDependencyEvidence.typeReferenceKinds, {
        import: 1, augmentation: 3, 'path-reference': 2, 'types-reference': 1, 'lib-reference': 1
    });
    assert.deepEqual(details.esmDependencyEvidence.unavailable, [
        {
            path: entry,
            reference: './unavailable',
            kind: 'augmentation',
            target: 'types/unavailable.d.ts',
            status: 'missing-declaration'
        },
        {
            path: entry,
            reference: 'direct.js',
            kind: 'path-reference',
            target: 'types/direct.js',
            status: 'missing-declaration',
            runtimeTarget: 'types/direct.js'
        },
        { path: entry, reference: 'external-types', kind: 'types-reference', status: 'external' },
        { path: entry, reference: 'dom', kind: 'lib-reference', status: 'compiler-lib' }
    ]);
    const properties = details.components.find(component => component.name === entry).properties;
    assert.deepEqual(properties.slice(1).map(({ value }) => JSON.parse(value)),
        details.esmDependencyEvidence.unavailable.map(({ path, ...rest }) => {
            assert.equal(path, entry);
            return rest;
        }));
});

test('observes exact npm tar members without retaining their source text', async () => {
    const pack = tar.pack();
    const bytes = buffer(pack);
    const path = 'esm/main.js';
    const source = 'export * from "./other.js";';
    pack.entry({ name: 'package/package.json' }, '{"name":"highcharts","version":"13.1.1"}');
    pack.entry({ name: 'package/' + path }, source);
    pack.finalize();
    const observer = observeCoreEsm();
    const npm = await inspectNpmTar(gzipSync(await bytes), { observer });
    assert.equal(npm.entryText.size, 0);
    assert.equal(new Map(npm.files).get(path), digest(source));
    assert.deepEqual(observer.members.get(path).references, ['./other.js']);
});
