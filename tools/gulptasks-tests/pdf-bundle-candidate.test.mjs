import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { collectCandidate } = require('../gulptasks/lib/pdf-bundle-candidate');

const supplier = { name: 'jspdf', version: '4.2.1' };
const commit = 'a'.repeat(40);
const registry = 'https://registry.npmjs.org/jspdf/4.2.1';
const raw = `https://raw.githubusercontent.com/parallax/jsPDF/${commit}`;
const evidence = `https://github.com/parallax/jsPDF/blob/${commit}/package-lock.json`;

function mockRelease(t, lock, metadata = { ...supplier, gitHead: commit }, release = supplier) {
    const responses = new Map([
        [registry, metadata],
        [`${raw}/package.json`, release],
        [`${raw}/package-lock.json`, lock]
    ]);
    return t.mock.method(globalThis, 'fetch', async (url, options) => {
        assert.equal(options.redirect, 'error');
        assert.ok(responses.has(url), url);
        return { ok: true, json: async () => responses.get(url) };
    });
}

function bundle(filename, sources, details = {}) {
    const source = filename.endsWith('.src.js') ? 'dist/jspdf.umd.js' : 'dist/jspdf.umd.min.js';
    return { filename, source, map: { version: 3, sources, ...details } };
}

test('proposes packages from each UMD variant using exact modern supplier lock paths', async t => {
    mockRelease(t, {
        ...supplier,
        lockfileVersion: 3,
        packages: {
            '': supplier,
            'node_modules/parent': { version: '1.2.3', license: 'ISC' },
            'node_modules/parent/node_modules/@group/child': { version: '2.4.0' },
            'node_modules/@group/child': { version: '9.0.0', license: 'MIT' },
            'node_modules/unused': { version: '1.0.0', license: 'MIT' }
        }
    });
    const result = await collectCandidate(supplier.name, supplier, [
        bundle('jspdf.js', [
            'node_modules/parent/index.js',
            'node_modules/@group/child/index.js',
            'src/index.js'
        ], { sourceRoot: '..' }),
        bundle('jspdf.src.js', [
            '../node_modules/parent/index.js',
            '../node_modules/parent/node_modules/@group/child/foo.js',
            '../node_modules/parent/node_modules/@group/child/bar.js'
        ])
    ], {
        components: [{
            name: 'parent',
            components: [{
                name: '@group/child',
                version: '2.4.0',
                purl: 'pkg:npm/%40group/child@2.4.0',
                license: 'Apache-2.0'
            }]
        }]
    });
    assert.deepEqual(result, {
        source: evidence,
        packages: [
            { name: '@group/child', version: '2.4.0', variants: ['jspdf.src.js'], license: 'Apache-2.0' },
            { name: '@group/child', version: '9.0.0', variants: ['jspdf.js'], license: 'MIT' },
            { name: 'parent', version: '1.2.3', variants: ['jspdf.js', 'jspdf.src.js'], license: 'ISC' }
        ],
        manualReview: []
    });
});

test('verifies a prior immutable release for the same supplier version and traverses a v1 lock', async t => {
    mockRelease(t, {
        ...supplier,
        lockfileVersion: 1,
        dependencies: {
            parent: {
                version: '1.2.3',
                dependencies: { nested: { version: '4.5.6' } }
            }
        }
    }, supplier);
    assert.deepEqual(await collectCandidate(supplier.name, supplier, [
        bundle('jspdf.js', ['../node_modules/parent/node_modules/nested/index.js'])
    ], { version: supplier.version, source: evidence }), {
        source: evidence,
        packages: [{ name: 'nested', version: '4.5.6', variants: ['jspdf.js'] }],
        manualReview: ['Confirm the license for nested@4.5.6.']
    });
});

test('flags unusable maps, unresolved paths, and non-registry or alias lock entries', async t => {
    mockRelease(t, {
        ...supplier,
        lockfileVersion: 2,
        packages: {
            '': supplier,
            'node_modules/parent': { version: '1.0.0', license: 'MIT' },
            'node_modules/alias': { name: 'other', version: '1.0.0' },
            'node_modules/local': { version: '1.0.0', resolved: 'file:local' }
        }
    });
    const result = await collectCandidate(supplier.name, supplier, [
        bundle('jspdf.js', [
            '../node_modules/parent/node_modules/other/index.js',
            '../node_modules/alias/index.js',
            '../node_modules/local/index.js',
            '../node_modules/parent/lib/node_modules/other/index.js'
        ]),
        bundle('jspdf.src.js', ['../node_modules/parent/index.js'], { file: 'wrong.js' }),
        { filename: 'missing.js', source: 'dist/missing.js', map: null }
    ]);
    assert.deepEqual(result, {
        source: evidence,
        packages: [],
        manualReview: [
            'jspdf.js: could not identify the npm package for "../node_modules/parent/lib/node_modules/other/index.js".',
            'jspdf.js: could not resolve node_modules/alias in the supplier release lock.',
            'jspdf.js: could not resolve node_modules/local in the supplier release lock.',
            'jspdf.js: could not resolve node_modules/parent/node_modules/other in the supplier release lock.',
            'jspdf.src.js: invalid or unsupported supplier sourcemap.',
            'missing.js: supplier sourcemap missing or unreadable.'
        ]
    });
});

test('rejects metadata with a mismatched version, untrusted commit, or unverifiable prior source', async t => {
    for (const [metadata, previous, reason] of [
        [{ ...supplier, version: '4.2.0', gitHead: commit }, null, /registry response/u],
        [{ ...supplier, gitHead: 'main' }, null, /release commit/u],
        [supplier, { version: '4.2.0', source: evidence }, /release commit/u],
        [supplier, { version: '4.2.1', source: 'https://example.com/package-lock.json' }, /release commit/u]
    ]) {
        const request = mockRelease(t, {}, metadata);
        const result = await collectCandidate(supplier.name, supplier, [
            bundle('jspdf.js', ['../node_modules/parent/index.js'])
        ], previous);
        assert.deepEqual(result.packages, []);
        assert.equal(Object.hasOwn(result, 'source'), false);
        assert.match(result.manualReview[0], reason);
        assert.equal(request.mock.callCount(), 1);
        request.mock.restore();
    }
});

test('requires agreement between the npm version, release manifest, and lockfile root', async t => {
    const mismatched = { ...supplier, version: '4.2.0' };
    for (const [release, lock, reason] of [
        [mismatched, { ...supplier, lockfileVersion: 1, dependencies: {} }, /npm version/u],
        [supplier, { ...mismatched, lockfileVersion: 1, dependencies: {} }, /npm version/u],
        [supplier, { ...supplier, lockfileVersion: 3, packages: { '': mismatched } }, /root package/u]
    ]) {
        const request = mockRelease(t, lock, { ...supplier, gitHead: commit }, release);
        const result = await collectCandidate(supplier.name, supplier, []);
        assert.deepEqual(result.packages, []);
        assert.equal(Object.hasOwn(result, 'source'), false);
        assert.match(result.manualReview[0], reason);
        request.mock.restore();
    }
});
