/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import gulp from 'gulp';
import zip from 'gulp-zip';
import {
    fileInventory, recordCandidateEvidence, sha256
} from '../nightly-package-validation-prototype/package-evidence.mjs';
import scriptsMinify from '../libs/scripts-minify.js';
import { readPackResult } from '../nightly-package-validation-prototype/npm-pack.mjs';

const cli = fileURLToPath(new URL('./core.mjs', import.meta.url));
const identity = { sourceSha: 'b'.repeat(40), runId: '100', attempt: '2' };
const version = '13.1.1';
const zipVersion = `${version}-modified`;
const core = `!/**\n * Highcharts JS v${zipVersion} (2026-09-20)\n */\n`;
const reports = ['index.json', 'npm.cdx.json', 'zip.cdx.json'];
const variants = {
    stock: ['highstock.js', 'Highcharts Stock'],
    maps: ['highmaps.js', 'Highcharts Maps'],
    gantt: ['highcharts-gantt.js', 'Highcharts Gantt JS']
};
const products = { core: ['highcharts.js', 'Highcharts JS'], ...variants };

async function writeZip(root, name, entries) {
    for (const [path, bytes] of Object.entries(entries)) {
        await writeFile(join(root, 'code', path), bytes);
    }
    await pipeline(
        gulp.src(Object.keys(entries).map(path => `code/${path}`), { base: root, cwd: root }),
        zip(name),
        gulp.dest(root)
    );
    return join(root, name);
}

async function fixture(t, bundles = {}) {
    const root = await mkdtemp(join(tmpdir(), 'sbom-cli-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const candidate = join(root, 'candidate');
    const staged = join(root, 'staged');
    await Promise.all(
        [candidate, staged, join(root, 'code')].map(directory => mkdir(directory))
    );

    const entries = Object.fromEntries(Object.values(products).map(([path, banner]) => [
        path, bundles[path]?.bundle ?? core.replace('Highcharts JS', banner)
    ]));
    if (Object.keys(bundles).length) {
        await mkdir(join(staged, 'es-modules/masters'), { recursive: true });
    }
    for (const [entry, { source, modulePath, module }] of Object.entries(bundles)) {
        await writeFile(join(staged, modulePath), module);
        await writeFile(join(staged, entry.replace(/\.js$/u, '.src.js')), source);
    }
    await Promise.all([
        ...Object.entries(entries).map(([path, bytes]) => writeFile(join(staged, path), bytes)),
        writeFile(join(staged, 'package.json'), JSON.stringify({
            name: 'highcharts',
            version,
            main: 'highcharts.js',
            peerDependencies: { jspdf: '^4.1.0', 'svg2pdf.js': '^2.7.0' },
            peerDependenciesMeta: { jspdf: { optional: true }, 'svg2pdf.js': { optional: true } }
        }))
    ]);
    const pack = execFileSync('npm', ['pack', './staged', '--ignore-scripts', '--offline', '--json'], {
        cwd: root,
        encoding: 'utf8',
        env: { ...process.env, npm_config_cache: join(root, 'npm-cache') },
        shell: process.platform === 'win32'
    });
    const { filename } = readPackResult(pack, 'highcharts');
    const files = fileInventory(staged);
    const buildAttempt = '1';
    const build = JSON.stringify({
        sourceSha: identity.sourceSha,
        runId: identity.runId,
        buildAttempt,
        workflowSha: identity.sourceSha,
        metadataBefore: 'c'.repeat(40),
        metadataAfter: 'c'.repeat(40),
        sourceLockSha256: 'd'.repeat(64),
        node: process.version,
        npm: '11.20.0',
        directorySha256: sha256(JSON.stringify(files)),
        files
    });
    await Promise.all([
        rename(join(root, filename), join(candidate, 'candidate.tgz')),
        writeFile(join(candidate, 'build-manifest.json'), build),
        writeFile(join(candidate, 'pack.json'), pack)
    ]);
    const digest = recordCandidateEvidence(root, 'highcharts', identity);

    async function handoff(path, name = 'handoff.json', product, legacyCore = false) {
        const result = join(root, name);
        const [entry] = products[product ?? 'core'];
        const inputs = bundles[entry];
        await writeFile(result, JSON.stringify({
            sourceSha: identity.sourceSha,
            runId: identity.runId,
            product,
            buildAttempt,
            version,
            zipVersion,
            buildManifestSha256: sha256(build),
            zipSha256: sha256(await readFile(path)),
            ...(inputs && { [legacyCore ? 'coreBundle' : 'bundle']: {
                swcVersion: scriptsMinify.swcVersion,
                entrySha256: sha256(inputs.bundle),
                mapSha256: sha256(inputs.map),
                sourceSha256: sha256(inputs.source)
            } })
        }));
        return result;
    }

    function productZip(product) {
        const [entry] = products[product];
        const inputs = bundles[entry];
        return writeZip(root, `${product}.zip`, {
            [entry]: entries[entry],
            ...(product === 'maps' || product === 'gantt' ? { 'highcharts.js': entries['highcharts.js'] } : {}),
            ...(inputs && { [entry.replace(/\.js$/u, '.src.js')]: inputs.source, [entry + '.map']: inputs.map })
        });
    }
    const zipFile = await productZip('core');
    const handoffFile = await handoff(zipFile);

    function run(output, options = {}) {
        const result = spawnSync(process.execPath, [
            cli,
            '--candidate', candidate,
            '--zip', options.zip ?? zipFile,
            '--handoff', options.handoff ?? handoffFile,
            '--output', output,
            '--source-sha', identity.sourceSha,
            '--run-id', identity.runId,
            '--attempt', options.attempt ?? identity.attempt,
            '--candidate-sha256', options.digest ?? digest,
            ...(options.product ? ['--product', options.product] : []),
            ...(options.bundleFlag ? [options.bundleFlag] : [])
        ], { encoding: 'utf8' });
        assert.ifError(result.error);
        return result;
    }

    const zipDigest = sha256(await readFile(zipFile));
    return { root, digest, zipDigest, handoff, run, entries, productZip };
}

test('Core SBOM CLI binds npm and ZIP evidence and preserves a previous report', async t => {
    const { root, digest, zipDigest, handoff, run } = await fixture(t);
    const output = join(root, 'report');
    const first = run(output);
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual((await readdir(output)).sort(), reports);

    const readReports = () => Promise.all(reports.map(name => readFile(join(output, name), 'utf8')));
    const originals = await readReports();
    const index = JSON.parse(originals[0]);
    assert.equal(index.sourceSha, identity.sourceSha);
    assert.equal(index.runId, identity.runId);
    assert.equal(index.attempt, identity.attempt);
    assert.equal(index.buildAttempt, '1');
    assert.deepEqual(index.artifacts.map(({ channel, sha256, coverage, sbom, sbomSha256 }) => (
        [channel, sha256, coverage, sbom, sbomSha256]
    )), [
        ['npm', digest, 'partial', 'npm.cdx.json', sha256(originals[1])],
        ['zip', zipDigest, 'partial', 'zip.cdx.json', sha256(originals[2])]
    ]);
    assert.deepEqual(index.artifacts[0].externalPeers.map(({ name, range, optional }) => (
        [name, range, optional]
    )), [['jspdf', '^4.1.0', true], ['svg2pdf.js', '^2.7.0', true]]);
    assert.equal(new Map(index.artifacts[0].files).get('highcharts.js'), sha256(core));
    for (const [contents, expectedVersion] of [[originals[1], version], [originals[2], zipVersion]]) {
        const bom = JSON.parse(contents);
        assert.equal(bom.bomFormat, 'CycloneDX');
        assert.equal(bom.specVersion, '1.6');
        assert.equal(bom.metadata.component.version, expectedVersion);
        assert(bom.compositions.some(composition => composition.aggregate === 'incomplete'));
    }

    const second = run(output);
    assert.notEqual(second.status, 0, second.stdout);
    assert.deepEqual(await readReports(), originals);

    const changedZip = await writeZip(root, 'changed.zip', { 'highcharts.js': core + 'changed' });
    const failures = [
        ['missing-core-bundle', { bundleFlag: '--require-core-bundle' }, /Expected Core minifier evidence/u],
        ['zip-digest', { zip: changedZip }, /zip.*digest|zip.*SHA-256/iu],
        ['candidate-digest', { digest: '0'.repeat(64) }, /Candidate tarball digest mismatch/u],
        ['candidate-attempt', { attempt: '1' }, /Candidate provenance attempt mismatch/u],
        ['different-core-entry', {
            zip: changedZip,
            handoff: await handoff(changedZip, 'changed-handoff.json')
        }, /Core entry differs/iu]
    ];
    for (const [name, options, expected] of failures) {
        const rejected = join(root, name);
        const result = run(rejected, options);
        assert.notEqual(result.status, 0, result.stdout);
        assert.match(result.stderr, expected);
        await assert.rejects(readdir(rejected), { code: 'ENOENT' });
    }
});

test('chart variants share a verified npm inventory and pair with their own ZIP entry', async t => {
    const { root, handoff, run, entries: variantEntries } = await fixture(t);
    const coreOutput = join(root, 'core-report');
    const coreResult = run(coreOutput);
    assert.equal(coreResult.status, 0, coreResult.stderr);
    const sharedNpm = await readFile(join(coreOutput, 'npm.cdx.json'), 'utf8');

    for (const [product, [entry, banner]] of Object.entries(variants)) {
        // The release filters retain Core in the Maps and Gantt archives.
        const entries = { [entry]: variantEntries[entry] };
        if (product !== 'stock') {
            entries['highcharts.js'] = core;
        }
        const zip = await writeZip(root, `${product}.zip`, entries);
        const record = await handoff(zip, `${product}.json`, product);
        const report = join(root, product);
        const result = run(report, { product, zip, handoff: record });
        assert.equal(result.status, 0, result.stderr);
        assert.match(run(join(root, `${product}-missing-bundle`), {
            product, zip, handoff: record, bundleFlag: '--require-bundle'
        }).stderr, /Expected Highcharts .+ minifier evidence/u);
        assert.equal(await readFile(join(report, 'npm.cdx.json'), 'utf8'), sharedNpm);
        const zipBom = JSON.parse(await readFile(join(report, 'zip.cdx.json'), 'utf8'));
        assert.equal(zipBom.metadata.component.name, banner.replace(/ JS$/u, ''));
        const index = JSON.parse(await readFile(join(report, 'index.json'), 'utf8'));
        assert.equal(index.product, product);
        assert.equal(index.packageEntry, entry);

        entries[entry] += 'changed';
        const changed = await writeZip(root, `${product}-changed.zip`, entries);
        const rejected = run(join(root, `${product}-rejected`), {
            product,
            zip: changed,
            handoff: await handoff(changed, `${product}-changed.json`, product)
        });
        assert.notEqual(rejected.status, 0);
        assert.match(rejected.stderr, /entry differs between ZIP and npm/u);
    }

    const stockZip = join(root, 'stock.zip');
    const stockHandoff = join(root, 'stock.json');
    assert.match(run(join(root, 'wrong-handoff'), {
        product: 'maps', zip: stockZip, handoff: stockHandoff
    }).stderr, /handoff mismatch: product/u);
    assert.match(run(join(root, 'wrong-zip'), {
        product: 'maps', zip: stockZip,
        handoff: await handoff(stockZip, 'relabeled-stock.json', 'maps')
    }).stderr, /Found another product entry point/u);
});

test('CLI verifies the shipped entry and map for each product and rejects stale attribution', async t => {
    const inputs = Object.fromEntries(await Promise.all(Object.entries(products).map(async ([product, [entry, banner]]) => {
        const modulePath = 'es-modules/masters/' + entry.replace(/\.js$/u, '.src.js');
        const module = `globalThis.${product}Example = location.href.toUpperCase();`;
        const source = [
            '/*!', ` * @license ${banner} v${zipVersion} (2026-09-20)`, ' */',
            `;// ./code/${modulePath}`, module, '__webpack_exports__ = __webpack_exports__["default"];', '/******/', ''
        ].join('\n');
        const { code, map } = await scriptsMinify(source);
        return [entry, { source, modulePath, module, map, bundle: code }];
    })));
    const valid = await fixture(t, inputs);
    // Both containers and their fresh producer hashes agree on the changed entry.
    // Only replaying the retained source and map exposes the stale attribution.
    const stale = await fixture(t, Object.fromEntries(Object.entries(inputs).map(([entry, input]) => [
        entry, { ...input, bundle: input.bundle + '/* changed */' }
    ])));

    for (const [product, [entry]] of Object.entries(products)) {
        const { bundle, source, map, modulePath } = inputs[entry];
        const zip = await valid.productZip(product);
        const handoff = await valid.handoff(zip, `${product}.json`, product);
        const report = join(valid.root, product);
        const result = valid.run(report, { product, zip, handoff, bundleFlag: '--require-bundle' });
        assert.equal(result.status, 0, result.stderr);
        const index = JSON.parse(await readFile(join(report, 'index.json'), 'utf8'));
        assert.equal(index.bundleEvidence.mapSha256, sha256(map));
        assert.equal(index.bundleEvidence.sourceSha256, sha256(source));
        assert.equal(index.bundleEvidence.entrySha256, sha256(bundle));
        assert.equal(index.bundleEvidence.modules.length, 1);
        assert(index.bundleEvidence.attributedBytes > 0);
        assert.equal(index.bundleEvidence.attributedBytes + index.bundleEvidence.unattributedBytes, Buffer.byteLength(bundle));
        for (const [channel, location] of [['npm', entry], ['zip', 'code/' + entry]]) {
            const bom = JSON.parse(await readFile(join(report, channel + '.cdx.json'), 'utf8'));
            assert.equal(bom.components[0].name, modulePath);
            assert.equal(bom.components[0].evidence.occurrences[0].location, location);
            assert(bom.dependencies[0].dependsOn.includes(bom.components[0]['bom-ref']));
        }

        if (product === 'core') {
            assert.deepEqual(index.coreBundle, index.bundleEvidence);
            const legacyReport = join(valid.root, 'legacy-core');
            const legacy = valid.run(legacyReport, {
                zip, handoff: await valid.handoff(zip, 'legacy-core.json', undefined, true),
                bundleFlag: '--require-core-bundle'
            });
            assert.equal(legacy.status, 0, legacy.stderr);
            const legacyIndex = JSON.parse(await readFile(join(legacyReport, 'index.json'), 'utf8'));
            assert.deepEqual(legacyIndex.coreBundle, index.coreBundle);
        } else {
            assert(!Object.hasOwn(index, 'coreBundle'));
        }

        const staleZip = await stale.productZip(product);
        const rejected = join(stale.root, product);
        const failure = stale.run(rejected, {
            product, zip: staleZip, handoff: await stale.handoff(staleZip, `${product}.json`, product),
            bundleFlag: '--require-bundle'
        });
        assert.notEqual(failure.status, 0);
        assert.match(failure.stderr, /minified entry differs from SWC replay/u);
        assert(failure.stderr.includes(entry));
        await assert.rejects(readdir(rejected), { code: 'ENOENT' });
    }
});
