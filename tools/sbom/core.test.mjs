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

async function fixture(t, bundleInputs) {
    const root = await mkdtemp(join(tmpdir(), 'sbom-cli-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const candidate = join(root, 'candidate');
    const staged = join(root, 'staged');
    await Promise.all(
        [candidate, staged, join(root, 'code')].map(directory => mkdir(directory))
    );

    const variants = {
        stock: ['highstock.js', 'Highcharts Stock'],
        maps: ['highmaps.js', 'Highcharts Maps'],
        gantt: ['highcharts-gantt.js', 'Highcharts Gantt JS']
    };
    const variantEntries = Object.fromEntries(Object.values(variants).map(([path, banner]) => [
        path, core.replace('Highcharts JS', banner)
    ]));
    const entry = bundleInputs?.bundle ?? core;
    if (bundleInputs) {
        await mkdir(join(staged, 'es-modules', 'Core'), { recursive: true });
        await writeFile(join(staged, 'es-modules/Core/Example.js'), bundleInputs.module);
        await writeFile(join(staged, 'highcharts.src.js'), bundleInputs.source);
    }
    await Promise.all([
        writeFile(join(staged, 'highcharts.js'), entry),
        ...Object.entries(variantEntries).map(([path, bytes]) => writeFile(join(staged, path), bytes)),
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

    async function handoff(path, name = 'handoff.json', product) {
        const result = join(root, name);
        await writeFile(result, JSON.stringify({
            sourceSha: identity.sourceSha,
            runId: identity.runId,
            product,
            buildAttempt,
            version,
            zipVersion,
            buildManifestSha256: sha256(build),
            zipSha256: sha256(await readFile(path)),
            ...(bundleInputs && { coreBundle: {
                swcVersion: scriptsMinify.swcVersion,
                entrySha256: sha256(entry),
                mapSha256: sha256(bundleInputs.map),
                sourceSha256: sha256(bundleInputs.source)
            } })
        }));
        return result;
    }

    const zipFile = await writeZip(root, 'core.zip', {
        'highcharts.js': entry,
        ...(bundleInputs && { 'highcharts.src.js': bundleInputs.source, 'highcharts.js.map': bundleInputs.map })
    });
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
            ...(options.requireBundle ? ['--require-core-bundle'] : [])
        ], { encoding: 'utf8' });
        assert.ifError(result.error);
        return result;
    }

    const zipDigest = sha256(await readFile(zipFile));
    return { root, digest, zipDigest, handoff, run, variants, variantEntries };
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
        ['missing-core-bundle', { requireBundle: true }, /Expected Core minifier evidence/u],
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
    const { root, handoff, run, variants, variantEntries } = await fixture(t);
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

test('Core CLI verifies the map against both shipped entries and rejects stale evidence', async t => {
    const module = 'globalThis.coreExample = location.href.toUpperCase();';
    const source = [
        '/*!', ` * @license Highcharts JS v${zipVersion} (2026-09-20)`, ' */',
        ';// ./code/es-modules/Core/Example.js', module, '/******/', ''
    ].join('\n');
    const { code, map } = await scriptsMinify(source);
    const inputs = { source, module, map, bundle: code };
    const valid = await fixture(t, inputs);
    const report = join(valid.root, 'report');
    const result = valid.run(report, { requireBundle: true });
    assert.equal(result.status, 0, result.stderr);
    const index = JSON.parse(await readFile(join(report, 'index.json'), 'utf8'));
    assert.equal(index.coreBundle.mapSha256, sha256(map));
    assert.equal(index.coreBundle.sourceSha256, sha256(source));
    assert.equal(index.coreBundle.entrySha256, sha256(code));
    assert.equal(index.coreBundle.modules.length, 1);
    for (const [channel, location] of [['npm', 'highcharts.js'], ['zip', 'code/highcharts.js']]) {
        const bom = JSON.parse(await readFile(join(report, channel + '.cdx.json'), 'utf8'));
        assert.equal(bom.components[0].name, 'es-modules/Core/Example.js');
        assert.equal(bom.components[0].evidence.occurrences[0].location, location);
        assert(bom.dependencies[0].dependsOn.includes(bom.components[0]['bom-ref']));
    }

    // Both containers and their fresh producer hashes agree on the changed entry.
    // Only replaying the retained source and map exposes the stale attribution.
    const stale = await fixture(t, { ...inputs, bundle: code + '/* changed */' });
    const rejected = join(stale.root, 'stale-report');
    const failure = stale.run(rejected, { requireBundle: true });
    assert.notEqual(failure.status, 0);
    assert.match(failure.stderr, /minified entry differs from SWC replay/u);
    await assert.rejects(readdir(rejected), { code: 'ENOENT' });
});
