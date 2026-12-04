/*
 * Copyright (C) Highsoft AS
 */

import { createHash } from 'node:crypto';
import { parseSync } from '@swc/core';

const webpackVersion = '5.110.2';
const tarballSha512 = '4dc88badf33bce0123a86758f39d47922ac3b123d081316c590a65f681ea300318b078440b46ca8ec72f8e99f3fa9cf1d7484b0bca88480a46aec9eb08fe14b5';
const marker = /^\/\*{6}\/\s*\/\* webpack\/runtime\/([^*]+) \*\/\s*$/u;
const prefix = '/******/';
const bootstrap = new Map([
    ['// The module cache', {
        name: 'module cache', target: '__webpack_module_cache__', kind: 'VariableDeclarator', lines: 2,
        digests: [
            '98fe54b993e26d6bd449b3f33130bbc4c2addb177ea81e728c52804e676288a2',
            'a8381c9fa8a740e99b07117933de1a4d6718789529b455924759744f92b734ce'
        ]
    }],
    ['// The require scope', {
        name: 'require scope', target: '__webpack_require__', kind: 'VariableDeclarator', lines: 2,
        digests: [
            '939e32473b620a52f25beefe88e19611b33ed176d49ada3942434321c7fdc486',
            '3a6681b12f2d09aa379b4794d42e10f81943bcb52046558ac873869ed300b3d0'
        ]
    }],
    ['// The require function', {
        name: 'require function', target: '__webpack_require__', kind: 'FunctionDeclaration', lines: 20,
        digests: [
            '49773dde523a36f1715b6adb1c06f41344d65143474bfb67ccedd58ccc01476b',
            '6c8f913263a82c8eee6d2d626339166839fd7e11c22a84aeeb6a607f0f4ef5d4'
        ]
    }]
]);
const pin = new Map([
    ['define property getters', {
        property: 'd',
        digests: [
            '8d8c5061da6a7194a457a4e0e3373f0481cfa06d63b232ec133e26d9ee72afa4',
            'a2d0309c3f1be39764f0e64f7a0bc6c140e28c9c4d07f40f7575e907fc0e5b13',
            'b345a7758b32e9d0981ed5235673daf8433952b6697b472e9612c281b0981e92'
        ]
    }],
    ['hasOwnProperty shorthand', {
        property: 'o',
        digests: [
            'f8f772e91ef01c31c24c1783cc3215e59aae137bfeb58eb444103b8452a02a21',
            '879ef0e1b84a89a96ea7cda071cd83db153079d7f775eab2f7f51422a8e4c20e'
        ]
    }],
    ['compat get default export', {
        property: 'n',
        digests: [
            'e8954e94b35e58fb95f346aa2babf3dd8581181566bfa217efa6bb450969ea61',
            'a403027800b1bd703d5a849682846e73e83050e21f456a20b05e2c5f12e685c6'
        ]
    }],
    ['concatenation wrap', {
        property: 'cw',
        digests: ['b9a056df9348ce4f8c4f2bc53464404abe529f8e57a1397506db7930a7fd1227']
    }]
]);

// Match complete runtime blocks generated from the verified webpack tarball,
// then confirm the assignment is JavaScript rather than quoted example text.
export function webpackRuntimeRegions(source) {
    if (Buffer.isBuffer(source)) {
        const text = source.toString('utf8');
        if (!Buffer.from(text).equals(source)) {
            return [];
        }
        source = text;
    }
    const lines = source.split('\n');
    const regions = [];
    let offset = 0;
    for (const [line, text] of lines.entries()) {
        const lineOffset = offset;
        const name = marker.exec(text)?.[1];
        const target = pin.get(name);
        const startOffset = offset + Buffer.byteLength(text) + 1;
        offset = startOffset;
        const block = text.startsWith(prefix) ? bootstrap.get(text.slice(prefix.length).trim()) : undefined;
        if (block) {
            const raw = lines.slice(line, line + block.lines);
            if (raw.length === block.lines && raw.every(line => line.startsWith(prefix))) {
                const body = raw.map(line => line.slice(prefix.length).trim()).filter(Boolean).join('\n');
                if (block.digests.includes(createHash('sha256').update(body).digest('hex'))) {
                    regions.push({
                        name: block.name, start: line, end: line + raw.length, target: block.target, kind: block.kind,
                        startOffset: lineOffset, endOffset: lineOffset + raw.reduce((sum, line) => sum + Buffer.byteLength(line) + 1, 0)
                    });
                }
            }
        }
        if (!target) {
            continue;
        }
        const body = [];
        let endOffset = startOffset;
        let end = line + 1;
        for (; end < lines.length && lines[end].startsWith(prefix) && !marker.test(lines[end]); ++end) {
            const text = lines[end].slice(prefix.length).trim();
            if (!text) {
                break;
            }
            body.push(text);
            endOffset += Buffer.byteLength(lines[end]) + 1;
        }
        const sha256 = createHash('sha256').update(body.join('\n')).digest('hex');
        if (target.digests.includes(sha256)) {
            regions.push({
                name, start: line + 1, end, target: target.property,
                kind: 'AssignmentExpression', startOffset, endOffset
            });
        }
    }
    if (!regions.length) {
        return [];
    }

    const verified = new Set();
    let ast;
    try {
        ast = parseSync(source, { syntax: 'ecmascript' });
    } catch {
        return [];
    }
    const stack = [ast];
    while (stack.length && verified.size < regions.length) {
        const node = stack.pop();
        const symbol = node.type === 'AssignmentExpression' && node.left.type === 'MemberExpression' &&
            node.left.object.value === '__webpack_require__' ? node.left.property.value :
            node.type === 'VariableDeclarator' ? node.id.value : node.identifier?.value;
        if (symbol) {
            for (const region of regions) {
                if (region.kind === node.type && region.target === symbol && node.span.start > region.startOffset &&
                    node.span.end <= region.endOffset) {
                    verified.add(region);
                }
            }
        }
        const children = Object.values(node);
        for (let i = children.length - 1; i >= 0; --i) {
            const child = children[i];
            if (child && typeof child === 'object' && !('start' in child)) {
                stack.push(child);
            }
        }
    }
    return regions.filter(region => verified.has(region)).map(({ name, start, end }) => ({ name, start, end }));
}

export function webpackRuntimeInventory(records) {
    if (!records.length) {
        return { components: [], dependencies: [] };
    }
    const ref = 'highcharts:generated-source:webpack:runtime';
    const paths = new Set(records.map(({ path }) => path));
    return {
        components: [{
            type: 'library',
            'bom-ref': ref,
            name: 'Webpack emitted runtime helpers',
            description: 'Runtime blocks matching generated Webpack templates from the release lock.',
            licenses: [{ license: { id: 'MIT' } }],
            externalReferences: [{
                type: 'distribution',
                url: `https://registry.npmjs.org/webpack/-/webpack-${webpackVersion}.tgz`,
                hashes: [{ alg: 'SHA-512', content: tarballSha512 }]
            }],
            properties: [{ name: 'highcharts:release-lock-webpack-version', value: webpackVersion }],
            evidence: { occurrences: [...paths].sort().map(location => ({ location })) }
        }],
        dependencies: [{ ref: 'product', dependsOn: [ref] }]
    };
}
