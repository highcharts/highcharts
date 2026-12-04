/*
 * Copyright (C) Highsoft AS
 */

import { createHash } from 'node:crypto';
import { minifySync, parseSync } from '@swc/core';

const versionPin = '13.1.1';
const compilerVersion = '5.9.3';
const releaseRevision = '81b13135ebaf3a2bedc9383b7f4aa84bde77eda6';
const compilerTarSha512 = '8e5d6f6733c38a72ebf5e52ddc9feded5e8580d130f508ef04f772b33f4a7d00c3e357d0ac2d98e2f290762694a454f86d795bd511e12e9a7cc2d9ba3394e04b';
const legacyCompilerVersion = '3.9.10';
const legacyCompilerTarSha512 = 'c3a7c8c5513f1f53e42ca7023ec16a284ecabfb414c2153ca9063632e7995d6c7970f65dc05ba92e028adef9ed70af7c06d34766d005e0b03fca5d9aee4f11e9';
const legacyExtendsSha256 = '67a8ed251abba0ced44252193e3522e437ef701597abed5c741e729679945965';

// Fallback bodies from the SHA-512-verified TypeScript 5.9.3 npm compiler,
// formatted by SWC without compression or identifier mangling.
const helperDigests = new Map([
    ['__assign', 'fefc1ea23c3bf4899465c4874d95adfd10e19dee07406e65408f5b609e49a122'],
    ['__awaiter', 'a56f363ee668b46e2d40a1b01493558bee667afdd6ce9e66c05e53b04bceb719'],
    ['__extends', '8e68955474422d7bba398b073ae3d9336f7496de3fe8f9d7deb291d7783258d0'],
    ['__generator', 'f17f78f5b5386d5eb9a36fc45cae44f4112b5c32b066093750cf3bbc6b59f619'],
    ['__rest', 'cb0bdbc92a44641703a6b885e67fc763252ac3676924a5139bdc4f1db7a2c3db'],
    ['__spreadArray', 'c06aced7d12ec64c02cb5428fcdee409a4b49537cad344bb0b93ccd857383bb6']
]);
// Webpack rewrites top-level 'this' inside modules to 'undefined'.
const initializer = /^\((this|undefined) && \1\.(__[A-Za-z]+)\) \|\| /u;

export function coreCompilerHelperMember(path) {
    return /^code\/es5\/(?:es-modules\/.+\.js|.+\.src\.js)$/u.test(path);
}

function compilerReference(version, sha512) {
    return {
        type: 'distribution',
        url: `https://registry.npmjs.org/typescript/-/typescript-${version}.tgz`,
        hashes: [{ alg: 'SHA-512', content: sha512 }]
    };
}

function memberHelpers(bytes, source) {
    const matching = new Set();
    const different = new Set();
    let legacyExtends = false;
    const ranges = [];
    const stack = [parseSync(source, { syntax: 'ecmascript' })];
    while (stack.length) {
        const node = stack.pop();
        if (node.type === 'VariableDeclarator' && node.init) {
            // SWC spans are one-based UTF-8 offsets, even in files containing
            // Unicode. An AST declaration excludes lookalikes in comments or strings.
            const { start, end } = node.init.span;
            const text = bytes.subarray(start - 1, end - 1).toString('utf8');
            const match = initializer.exec(text);
            const helper = match?.[2];
            if (helperDigests.has(helper)) {
                const fallback = text.slice(match[0].length);
                let { code } = minifySync(`globalThis.helper = (${fallback});`, { mangle: false, compress: false });
                const binding = node.id.value;
                if (helper === '__assign' && binding && binding !== helper) {
                    // Only rewrite the two known self-references after Webpack
                    // renames the declaration to avoid a binding collision.
                    code = code.replace(`function(){${binding}=Object.assign`, 'function(){__assign=Object.assign')
                        .replace(`return ${binding}.apply(this,arguments)`, 'return __assign.apply(this,arguments)');
                }
                const digest = createHash('sha256').update(code).digest('hex');
                let name;
                if (digest === helperDigests.get(helper)) {
                    matching.add(helper);
                    name = helper;
                } else if (helper === '__extends' && digest === legacyExtendsSha256) {
                    legacyExtends = true;
                    name = 'legacy-extends';
                } else {
                    different.add(helper);
                }
                if (name) {
                    ranges.push({ name, start: start - 1 + match[0].length, end: end - 1 });
                }
            }
        }
        for (const field of Object.values(node)) {
            if (field && typeof field === 'object' && !('start' in field)) {
                stack.push(field);
            }
        }
    }
    return { matching: [...matching].sort(), different: [...different].sort(), legacyExtends, ranges };
}

/**
 * Inventory verified helpers in the Core ZIP's standalone ES5 modules and
 * unminified entry points, and return the fallback ranges for SWC replay.
 */
export function inventoryCoreCompilerHelpers({ version, members }) {
    const files = [];
    const unavailable = [];
    const helpers = new Set();
    const sourceRanges = new Map();
    if (version === versionPin) {
        for (const path of [...members.keys()].filter(coreCompilerHelperMember).sort()) {
            const bytes = members.get(path);
            if (!bytes.includes('(this && this.__') && !bytes.includes('(undefined && undefined.__')) {
                continue;
            }
            try {
                const source = bytes.toString('utf8');
                if (!Buffer.from(source).equals(bytes)) {
                    throw new Error('JavaScript is not valid UTF-8.');
                }
                const { matching, different, legacyExtends, ranges } = memberHelpers(bytes, source);
                if (matching.length || legacyExtends) {
                    files.push({ path, helpers: matching, ...(legacyExtends && { legacyExtends }) });
                    for (const helper of matching) {
                        helpers.add(helper);
                    }
                    if (path.endsWith('.src.js') && !path.startsWith('code/es5/es-modules/')) {
                        sourceRanges.set(path, ranges);
                    }
                }
                if (different.length) {
                    unavailable.push({ path, reason: `Unmatched compiler helpers: ${different.join(', ')}.` });
                }
            } catch {
                unavailable.push({ path, reason: 'Could not parse the shipped JavaScript.' });
            }
        }
    }
    const summary = { files, unavailable };
    if (!files.length) {
        return { components: [], dependencies: [], summary };
    }

    const ref = 'highcharts:generated-source:typescript:emit-helpers';
    const includesLegacy = files.some(({ legacyExtends }) => legacyExtends);
    return {
        sourceRanges,
        components: [{
            type: 'library',
            'bom-ref': ref,
            name: 'TypeScript emitted runtime helpers',
            description: 'Generated helper bodies matching pinned TypeScript compiler references.',
            supplier: { name: 'Microsoft' },
            licenses: [{ license: { id: 'Apache-2.0' } }],
            externalReferences: [compilerReference(compilerVersion, compilerTarSha512), {
                type: 'vcs',
                url: `https://github.com/highcharts/highcharts/blob/${releaseRevision}/package-lock.json`
            }, ...(includesLegacy ? [compilerReference(legacyCompilerVersion, legacyCompilerTarSha512)] : [])],
            properties: [
                { name: 'highcharts:release-lock-compiler-version', value: compilerVersion },
                ...[...helpers].sort().map(helper => ({
                    name: `highcharts:emitted-helper:sha256:${helper}`,
                    value: helperDigests.get(helper)
                })),
                ...(includesLegacy ? [{
                    name: 'highcharts:emitted-helper:sha256:legacy-extends',
                    value: legacyExtendsSha256
                }] : [])
            ],
            evidence: { occurrences: files.map(({ path }) => ({ location: path })) }
        }],
        dependencies: [{ ref: 'product', dependsOn: [ref] }],
        summary
    };
}

export function addMinifiedCompilerHelpers(inventory, files) {
    if (!files.length) {
        return;
    }
    inventory.summary.minifiedFiles = files;
    inventory.components[0].evidence.occurrences.push(...files.map(({ path }) => ({ location: path })));
}
