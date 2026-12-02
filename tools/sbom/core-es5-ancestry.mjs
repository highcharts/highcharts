/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
// eslint-disable-next-line node/no-unpublished-import
import { parseSync, version as swcVersion } from '@swc/core';
import { inspectZip } from './zip-archive.mjs';

const zipSha256 = 'f3c71280ac93c59a9b069b59f5f1210e9cf4811f5d57a241c25fe5f5fa98f3d9';
const sourcePath = /^code\/es5\/(?!es-modules\/).+\.src\.js$/u;
const iconPaths = new Set(['annotations', 'annotations-advanced', 'stock-tools']
    .map(name => `code/es5/modules/${name}.src.js`));
const iconAssignments = {
    rebuilt: String.raw`iconString = "url(\"".concat(iconsURL).concat(iconName, "\")");`,
    released: String.raw`iconString = "url(\"".concat(iconsURL + iconName + "\"");`
};

// Full initializer AST fingerprints from SHA-512-verified compiler tarballs.
// Webpack replaces the generated top-level 'this' receiver with 'undefined'.
const helperPins = new Map([
    ['1a563fdcaf269aadb0ed709775635e36b1e7b0296cfe573fd481022bf910b2e5', '5.9.3'],
    ['4d0ff7ce2a1f6a99c6bc0436b62484aa598972f226bf4944722904370ebcdb28', '3.9.10']
]);
const astMetadata = new Set(['span', 'ctxt']);

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

function normalized(node, options = {}) {
    if (!node || typeof node !== 'object') {
        return node;
    }
    if (Array.isArray(node)) {
        return node.map(item => normalized(item, options));
    }
    if (node.type === 'ParenthesisExpression') {
        return normalized(node.expression, options);
    }
    if (options.helpers && node.type === 'VariableDeclarator' && node.id.type === 'Identifier' &&
        node.init?.type === 'BinaryExpression' && node.init.operator === '||') {
        const digest = sha256(JSON.stringify(normalized(node.init)));
        if (helperPins.has(digest)) {
            options.helpers.push({ binding: node.id.value, compiler: helperPins.get(digest), sha256: digest });
            return { ...normalized({ ...node, init: null }), init: { type: 'VerifiedExtendsInitializer' } };
        }
    }
    if (options.icon && node.type === 'AssignmentExpression' && node.left.value === 'iconString' &&
        JSON.stringify(normalized(node)) === options.icon) {
        options.iconOffsets.push(node.span.start - 1);
        return { type: 'VerifiedIconDiscrepancy' };
    }
    if (options.strings) {
        let head, tail;
        if (node.type === 'BinaryExpression' && node.operator === '+') {
            head = node.left;
            tail = [node.right];
        } else if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' &&
            node.callee.property.type === 'Identifier' && node.callee.property.value === 'concat' &&
            node.arguments.length && node.arguments.every(argument => !argument.spread) && !node.typeArguments) {
            head = node.callee.object;
            tail = node.arguments.map(argument => argument.expression);
        }
        if (head) {
            const first = normalized(head, options);
            if (first.type === 'StringLiteral' || first.type === 'StringAssembly') {
                // Keep every fragment and the order of every operand. Never
                // flatten an untyped/numeric addition into the surrounding string.
                return {
                    type: 'StringAssembly',
                    operands: [first, ...tail.map(item => normalized(item, options))]
                        .flatMap(item => (item.type === 'StringAssembly' ? item.operands : [item]))
                };
            }
        }
    }
    return Object.fromEntries(Object.entries(node).filter(([key]) => !astMetadata.has(key))
        .map(([key, value]) => [key, normalized(value, options)]));
}

export function compilerExtendsAstSha256(output) {
    const ast = parseSync(output.replace('this && this.__extends', 'undefined && undefined.__extends'));
    const helper = ast.body.flatMap(statement => statement.declarations ?? [])
        .find(declaration => declaration.id.value === '__extends');
    assert(helper?.init, 'Expected an emitted __extends initializer.');
    return sha256(JSON.stringify(normalized(helper.init)));
}

function parse(bytes) {
    const text = bytes.toString('utf8');
    assert(Buffer.from(text).equals(bytes), 'Invalid JavaScript UTF-8.');
    return parseSync(text, { syntax: 'ecmascript', isModule: false });
}

export function compareLegacySources(path, rebuilt, released) {
    const roots = { rebuilt: parse(rebuilt), released: parse(released) };
    const allowedIcon = iconPaths.has(path);
    for (const mode of ['formatting', 'extends', 'strings', ...(allowedIcon ? ['icon-discrepancy'] : [])]) {
        const options = {};
        const astHashes = {};
        for (const side of ['rebuilt', 'released']) {
            const icon = mode === 'icon-discrepancy' ?
                JSON.stringify(normalized(parseSync(iconAssignments[side]).body[0].expression)) : null;
            options[side] = {
                helpers: mode !== 'formatting' ? [] : null,
                strings: mode === 'strings' || mode === 'icon-discrepancy',
                icon,
                iconOffsets: []
            };
            astHashes[side] = sha256(JSON.stringify(normalized(roots[side], options[side])));
        }
        if (astHashes.rebuilt === astHashes.released) {
            const before = options.rebuilt.helpers ?? [];
            const after = options.released.helpers ?? [];
            assert.equal(before.length, after.length);
            const helpers = before.flatMap((helper, index) => {
                const other = after[index];
                assert.equal(helper.binding, other.binding);
                return helper.sha256 === other.sha256 ? [] : [{
                    binding: helper.binding,
                    rebuilt: helper.compiler,
                    released: other.compiler
                }];
            });
            if (mode === 'icon-discrepancy') {
                assert.equal(options.rebuilt.iconOffsets.length, 1);
                assert.equal(options.released.iconOffsets.length, 1);
            }
            return {
                path,
                rebuiltSha256: sha256(rebuilt),
                releasedSha256: sha256(released),
                normalizedAstSha256: astHashes.rebuilt,
                level: rebuilt.equals(released) ? 'byte-identical' : mode,
                helpers,
                ...(mode === 'icon-discrepancy' && {
                    iconDifference: {
                        rebuilt: iconAssignments.rebuilt,
                        released: iconAssignments.released,
                        rebuiltByteOffset: options.rebuilt.iconOffsets[0],
                        releasedByteOffset: options.released.iconOffsets[0]
                    }
                })
            };
        }
    }
    return { path, error: 'The ASTs differ outside the audited transformations.' };
}

async function run([zip, rebuiltCode]) {
    assert(zip && rebuiltCode,
        'Usage: node tools/sbom/core-es5-ancestry.mjs <Highcharts-13.1.1.zip> <rebuilt-code-directory>');
    assert.equal(swcVersion, '1.16.1', 'Use the pinned SWC parser.');
    const archive = await inspectZip(zip, { include: path => sourcePath.test(path), read: () => true });
    assert.equal(archive.sha256, zipSha256, 'The ZIP differs from the verified Core 13.1.1 release.');
    assert.equal(archive.files.length, 143, 'Unexpected number of ES5 source bundles.');
    const files = [];
    for (const [path] of archive.files) {
        const rebuilt = await readFile(join(rebuiltCode, path.slice('code/'.length)));
        files.push(compareLegacySources(path, rebuilt, archive.members.get(path)));
    }
    const counts = {};
    for (const { level = 'unresolved' } of files) {
        counts[level] = (counts[level] ?? 0) + 1;
    }
    process.stdout.write(JSON.stringify({ archiveSha256: archive.sha256, swcVersion, counts, files }, null, 2) + '\n');
    if (counts.unresolved || counts['icon-discrepancy'] !== iconPaths.size) {
        process.exitCode = 1;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    run(process.argv.slice(2)).catch(error => {
        process.stderr.write(error.message + '\n');
        process.exitCode = 1;
    });
}
