import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { refreshPdfInventory } = require('../gulptasks/lib/refresh-pdf-inventory.js');
const task = require.resolve('../gulptasks/unsorted/update-vendor.js');
const { vendorFiles } = require(task);
const suppliers = ['jspdf', 'svg2pdf.js'];
const candidatePackage = { name: 'codec', version: '2.0.0', license: 'MIT' };
const candidateReview = 'Check whether the revised codec is bundled.';

function hash(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

async function write(file, contents) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, contents);
}

async function writeBundle(root, [name, source, filename], bytes) {
    await write(join(root, 'node_modules', name, source), bytes);
    await write(join(root, 'vendor', filename), bytes);
}

async function createFixture(t) {
    const root = await mkdtemp(join(tmpdir(), 'highcharts-pdf-inventory-'));
    t.after(() => rm(root, { recursive: true, force: true }));

    const inventory = Object.fromEntries(suppliers.map(name => [name, {
        version: '1.0.0',
        license: 'MIT',
        files: {},
        source: `https://example.com/audited/${name}/package-lock.json`,
        components: [{
            name: 'codec',
            purl: 'pkg:npm/codec@1.0.0',
            version: '1.0.0',
            license: 'MIT',
            components: [{ name: 'Copied decoder', license: 'BSD-3-Clause' }]
        }, {
            name: 'Copied renderer',
            note: 'Preserve auditor notes.',
            license: 'MIT'
        }]
    }]));
    inventory['svg2pdf.js'].peerDependencies = { jspdf: '^1.0.0' };

    for (const name of suppliers) {
        const { version, license, peerDependencies } = inventory[name];
        await write(join(root, 'node_modules', name, 'package.json'), JSON.stringify({
            name, version, license, peerDependencies
        }));
    }

    for (const entry of vendorFiles) {
        const [name, , filename] = entry;
        const bytes = Buffer.from(`// ${filename} from ${name}\n`);
        await writeBundle(root, entry, bytes);
        if (inventory[name]) {
            inventory[name].files[filename] = hash(bytes);
        }
    }

    const file = join(root, 'tools/gulptasks/lib/pdf-bundle-components.json');
    const original = `${JSON.stringify(inventory, null, 4)}\n`;
    await write(file, original);
    await utimes(file, 1, 1);
    return { root, file, inventory, original, mtime: (await stat(file)).mtimeMs };
}

async function assertUnchanged({ file, original, mtime }) {
    assert.equal(await readFile(file, 'utf8'), original);
    assert.equal((await stat(file)).mtimeMs, mtime);
}

test('skips evidence collection and keeps the exact inventory when audited inputs match', async t => {
    const fixture = await createFixture(t);
    await refreshPdfInventory(vendorFiles, fixture.root, () => {
        assert.fail('Evidence collection should be skipped for audited inputs.');
    });
    await assertUnchanged(fixture);
});

test('records new hashes and manual review flags without replacing audited entries', async t => {
    const { root, file, inventory } = await createFixture(t);
    const entry = vendorFiles.find(([, , filename]) => filename === 'jspdf.src.js');
    const [name, source, filename] = entry;
    const bytes = Buffer.from('// Changed bytes under the same supplier version\n');
    const evidenceSource = 'https://example.com/candidate/package-lock.json';
    const map = {
        version: 3,
        sources: ['src/index.js'],
        sourcesContent: ['// Source code'],
        names: [],
        mappings: 'AAAA'
    };
    await writeBundle(root, entry, bytes);
    await write(join(root, 'node_modules', name, `${source}.map`), JSON.stringify(map));

    let calls = 0;
    async function collectCandidate(supplier, manifest, variants, previous) {
        calls++;
        assert.equal(supplier, name);
        assert.equal(manifest.version, '1.0.0');
        assert.deepEqual(previous, inventory[name]);
        const variant = variants.find(item => item.filename === filename);
        assert.equal(variant.source, source);
        assert.deepEqual(variant.bytes, bytes);
        assert.deepEqual(variant.map, map);
        return {
            source: evidenceSource,
            packages: [candidatePackage],
            manualReview: [candidateReview]
        };
    }
    await refreshPdfInventory(vendorFiles, root, collectCandidate);
    assert.equal(calls, 1);

    const refreshed = await readFile(file, 'utf8');
    const result = JSON.parse(refreshed);
    assert.deepEqual(result['svg2pdf.js'], inventory['svg2pdf.js']);
    const { pendingReview, ...audited } = result[name];
    assert.deepEqual(audited, inventory[name]);
    assert.equal(pendingReview.version, '1.0.0');
    assert.deepEqual(pendingReview.files, { ...audited.files, [filename]: hash(bytes) });
    assert.equal(pendingReview.source, evidenceSource);
    assert.deepEqual(pendingReview.packages, [candidatePackage]);
    assert.ok(pendingReview.manualReview.includes(candidateReview));
    assert.ok(pendingReview.manualReview.some(reason => reason.includes('Copied renderer')));
    assert.ok(pendingReview.manualReview.some(reason => reason.includes('Copied decoder')));

    await utimes(file, 1, 1);
    const mtime = (await stat(file)).mtimeMs;
    await refreshPdfInventory(vendorFiles, root, collectCandidate);
    await assertUnchanged({ file, original: refreshed, mtime });
});

test('leaves the inventory intact if a later supplier fails evidence collection', async t => {
    const fixture = await createFixture(t);
    for (const name of suppliers) {
        await write(join(fixture.root, 'node_modules', name, 'package.json'), JSON.stringify({
            name, version: '2.0.0', license: 'MIT'
        }));
    }

    const attempted = [];
    await assert.rejects(refreshPdfInventory(vendorFiles, fixture.root, async (name, manifest) => {
        attempted.push(name);
        assert.equal(manifest.version, '2.0.0');
        if (name === 'svg2pdf.js') {
            throw new Error('Evidence collection failed');
        }
        return { packages: [], manualReview: [candidateReview] };
    }), /Evidence collection failed/u);
    assert.deepEqual(attempted.sort(), suppliers);
    await assertUnchanged(fixture);
});

test('keeps a verified proposal when upstream is unavailable for the same bundle bytes', async t => {
    const { root, file } = await createFixture(t);
    const entry = vendorFiles.find(([, , filename]) => filename === 'jspdf.js');
    const [name, , filename] = entry;
    await writeBundle(root, entry, '// First update\n');
    await refreshPdfInventory(vendorFiles, root, () => ({
        source: 'https://example.com/candidate/package-lock.json',
        packages: [candidatePackage],
        manualReview: [candidateReview]
    }));
    const verified = await readFile(file, 'utf8');
    await utimes(file, 1, 1);
    const mtime = (await stat(file)).mtimeMs;

    const upstream = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
    await refreshPdfInventory(vendorFiles, root);
    assert.equal(upstream.mock.callCount(), 1);
    await assertUnchanged({ file, original: verified, mtime });

    const nextBytes = '// Second update\n';
    await writeBundle(root, entry, nextBytes);
    await refreshPdfInventory(vendorFiles, root);
    const { pendingReview } = JSON.parse(await readFile(file, 'utf8'))[name];
    assert.equal(pendingReview.files[filename], hash(nextBytes));
    assert.deepEqual(pendingReview.packages, []);
    assert.ok(pendingReview.manualReview.some(reason => reason.includes('HTTP 503')));
});

test('preserves manual inventory edits made while evidence is being collected', async t => {
    const { root, file, inventory } = await createFixture(t);
    const entry = vendorFiles.find(([, , filename]) => filename === 'jspdf.js');
    await writeBundle(root, entry, '// Updated jsPDF\n');
    inventory['svg2pdf.js'].components[0].note = 'Audit evidence checked while refresh was running.';
    const edited = `${JSON.stringify(inventory, null, 4)}\n`;

    await assert.rejects(refreshPdfInventory(vendorFiles, root, async () => {
        await writeFile(file, edited);
        return { packages: [], manualReview: [candidateReview] };
    }), /inventory changed during evidence collection/iu);
    assert.equal(await readFile(file, 'utf8'), edited);
});

test('gulp update-vendor writes review flags only with the explicit refresh option', async t => {
    const fixture = await createFixture(t);
    const bytes = Buffer.from('// Install updated jsPDF\n');
    const entry = vendorFiles.find(([, , filename]) => filename === 'jspdf.js');
    const [name, source, filename] = entry;
    const installed = join(fixture.root, 'node_modules', name, source);
    const vendor = join(fixture.root, 'vendor', filename);
    const mockFetch = join(fixture.root, 'mock-fetch.cjs');
    await write(installed, bytes);
    await write(join(fixture.root, 'gulpfile.cjs'), `require(${JSON.stringify(task)});\n`);
    await write(mockFetch, 'globalThis.fetch = async () => new Response(null, { status: 503 });\n');
    await symlink(dirname(require.resolve('gulp')), join(fixture.root, 'node_modules/gulp'), 'junction');

    function run(...flags) {
        return execFileSync(process.execPath, [
            '--require', mockFetch, require.resolve('gulp-cli/bin/gulp.js'), 'update-vendor', ...flags
        ], { cwd: fixture.root });
    }

    run();
    assert.deepEqual(await readFile(vendor), bytes);
    await assertUnchanged(fixture);

    const nextBytes = Buffer.from('// Install another update\n');
    await write(installed, nextBytes);
    await write(join(fixture.root, 'node_modules', name, 'package.json'), JSON.stringify({
        name, version: '2.0.0', license: 'MIT'
    }));
    run('--refresh-pdf-inventory');
    assert.deepEqual(await readFile(vendor), nextBytes);
    const { pendingReview } = JSON.parse(await readFile(fixture.file, 'utf8'))[name];
    assert.equal(pendingReview.version, '2.0.0');
    assert.equal(pendingReview.files[filename], hash(nextBytes));
    assert.ok(pendingReview.manualReview.some(reason => reason.includes('HTTP 503')));
});
