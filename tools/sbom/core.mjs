/*
 * Copyright (C) Highsoft AS
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { readCandidate } from './core-candidate.mjs';
import { productDefinitions, readZip } from './core-zip.mjs';
import { inventory } from './report.mjs';

const usage = `Usage: node tools/sbom/core.mjs --candidate DIR --zip FILE --handoff FILE
    --source-sha SHA --run-id ID --attempt N --candidate-sha256 HASH --output NEW_DIR
    [--product core|stock|maps|gantt] [--require-core-bundle]

Read evidence from one Nightly chart build. The attempt identifies the shared
highcharts candidate producer. Write partial npm and ZIP CycloneDX inventories
and their index for the chosen product (Core by default).`;
const keys = ['candidate', 'zip', 'handoff', 'source-sha', 'run-id', 'attempt', 'candidate-sha256', 'output'];

async function run() {
    const options = Object.fromEntries(keys.map(key => [key, { type: 'string' }]));
    const { values } = parseArgs({
        options: {
            ...options, product: { type: 'string', default: 'core' },
            'require-core-bundle': { type: 'boolean' }, help: { type: 'boolean' }
        }
    });
    if (values.help) {
        console.log(usage);
        return;
    }
    for (const key of keys) {
        assert(values[key], `Missing --${key}\n${usage}`);
    }
    const productId = values.product;
    assert(Object.hasOwn(productDefinitions, productId), `Unknown chart product ${productId}.\n${usage}`);
    const product = productDefinitions[productId];
    const label = productId === 'core' ? 'Core' : product.name;
    const identity = { sourceSha: values['source-sha'], runId: values['run-id'], attempt: values.attempt };
    const handoff = JSON.parse(await readFile(values.handoff, 'utf8'));
    const npm = await readCandidate(values.candidate, identity, values['candidate-sha256']);
    for (const [key, expected] of Object.entries({
        sourceSha: identity.sourceSha, runId: identity.runId, buildAttempt: npm.build.buildAttempt,
        buildManifestSha256: npm.buildManifestSha256, version: npm.version
    })) {
        assert.equal(handoff[key], expected, `${label} ZIP handoff mismatch: ${key}`);
    }
    if (productId !== 'core' || handoff.product !== undefined) {
        assert.equal(handoff.product, productId, `${label} ZIP handoff mismatch: product`);
    }
    if (values['require-core-bundle'] || handoff.coreBundle !== undefined) {
        assert(productId === 'core' && handoff.coreBundle && typeof handoff.coreBundle === 'object',
            'Expected Core minifier evidence in the ZIP handoff');
    }
    const coreBundle = handoff.coreBundle ? { files: npm.files, producer: handoff.coreBundle } : undefined;
    const zip = await readZip(values.zip, productId, { coreBundle });
    const evidence = zip.bundleEvidence;
    assert.equal(zip.sha256, handoff.zipSha256, `${label} ZIP SHA-256 mismatch`);
    assert.equal(zip.version, handoff.zipVersion, `${label} ZIP banner version mismatch`);
    assert.equal(zip.entrySha256, new Map(npm.files).get(product.entry), `${label} entry differs between ZIP and npm`);

    const peers = Object.entries(npm.manifest.peerDependencies ?? {}).map(([name, range]) => ({
        name, range, optional: npm.manifest.peerDependenciesMeta?.[name]?.optional === true,
        declaredIn: 'package.json', purpose: name.startsWith('@types/') ? 'type' : 'runtime'
    }));
    const reports = new Map();
    const artifacts = [];
    for (const [channel, artifact, bom, details] of [
        ['npm', npm, inventory(npm.name, npm, evidence?.npm.components ?? [], evidence?.npm.dependencies ?? []), {
            files: npm.files, externalPeers: peers,
            notes: [evidence ?
                'Source-map attribution covers the highcharts.js entry. Other bundles require additional evidence.' :
                'Packed files and declared peer ranges verified. Bundle composition requires additional evidence.']
        }],
        ['zip', zip, inventory(product.name, zip, zip.components, zip.dependencies), { notes: zip.notes }]
    ]) {
        const file = channel + '.cdx.json';
        const bytes = JSON.stringify(bom, null, 2) + '\n';
        reports.set(file, bytes);
        artifacts.push({
            channel, version: artifact.version, sha256: artifact.sha256, coverage: 'partial',
            sbom: file, sbomSha256: createHash('sha256').update(bytes).digest('hex'), ...details
        });
    }
    reports.set('index.json', JSON.stringify({
        ...identity, product: productId, packageEntry: product.entry,
        ...(evidence && { coreBundle: evidence.summary }),
        buildAttempt: handoff.buildAttempt, buildManifestSha256: npm.buildManifestSha256, artifacts
    }, null, 2) + '\n');
    // Reserve a fresh directory. Existing evidence is never overwritten on retry.
    await mkdir(values.output);
    try {
        for (const [file, bytes] of reports) {
            await writeFile(join(values.output, file), bytes, { flag: 'wx' });
        }
    } catch (error) {
        await rm(values.output, { recursive: true, force: true });
        throw error;
    }
    console.log(`Verified ${npm.files.length} npm files and ${zip.components.length} ${label} ZIP components. Both inventories are partial.`);
}

run().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
