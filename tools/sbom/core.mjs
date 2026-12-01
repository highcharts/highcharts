/*
 * Copyright (C) Highsoft AS
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { readCandidate } from './core-candidate.mjs';
import { readZip } from './core-zip.mjs';

const usage = `Usage: node tools/sbom/core.mjs --candidate DIR --zip FILE --handoff FILE
    --source-sha SHA --run-id ID --attempt N --candidate-sha256 HASH --output NEW_DIR

Read evidence from one Nightly Core build. The attempt identifies the candidate
producer. Write partial npm and ZIP CycloneDX inventories and their index.`;
const keys = ['candidate', 'zip', 'handoff', 'source-sha', 'run-id', 'attempt', 'candidate-sha256', 'output'];

function inventory(name, artifact, components, dependencies) {
    return {
        bomFormat: 'CycloneDX',
        specVersion: '1.6',
        version: 1,
        metadata: {
            component: {
                type: 'library',
                'bom-ref': 'product',
                name,
                version: artifact.version,
                supplier: { name: 'Highsoft AS' },
                hashes: [{ alg: 'SHA-256', content: artifact.sha256 }]
            }
        },
        components,
        dependencies,
        compositions: [{ aggregate: 'incomplete', assemblies: ['product'], dependencies: ['product'] }]
    };
}

async function run() {
    const options = Object.fromEntries(keys.map(key => [key, { type: 'string' }]));
    const { values } = parseArgs({ options: { ...options, help: { type: 'boolean' } } });
    if (values.help) {
        console.log(usage);
        return;
    }
    for (const key of keys) {
        assert(values[key], `Missing --${key}\n${usage}`);
    }
    const identity = { sourceSha: values['source-sha'], runId: values['run-id'], attempt: values.attempt };
    const handoff = JSON.parse(await readFile(values.handoff, 'utf8'));
    const npm = await readCandidate(values.candidate, identity, values['candidate-sha256']);
    for (const [key, expected] of Object.entries({
        sourceSha: identity.sourceSha, runId: identity.runId, buildAttempt: npm.build.buildAttempt,
        buildManifestSha256: npm.buildManifestSha256, version: npm.version
    })) {
        assert.equal(handoff[key], expected, `Core ZIP handoff mismatch: ${key}`);
    }
    const zip = await readZip(values.zip);
    assert.equal(zip.sha256, handoff.zipSha256, 'Core ZIP SHA-256 mismatch');
    assert.equal(zip.version, handoff.zipVersion, 'Core ZIP banner version mismatch');
    assert.equal(zip.entrySha256, new Map(npm.files).get('highcharts.js'), 'Core entry differs between ZIP and npm');

    const peers = Object.entries(npm.manifest.peerDependencies ?? {}).map(([name, range]) => ({
        name, range, optional: npm.manifest.peerDependenciesMeta?.[name]?.optional === true,
        declaredIn: 'package.json', purpose: name.startsWith('@types/') ? 'type' : 'runtime'
    }));
    const reports = new Map();
    const artifacts = [];
    for (const [channel, artifact, bom, details] of [
        ['npm', npm, inventory(npm.name, npm, [], []), {
            files: npm.files, externalPeers: peers,
            notes: ['Packed files and declared peer ranges verified. Bundle composition requires additional evidence.']
        }],
        ['zip', zip, inventory('Highcharts Core', zip, zip.components, zip.dependencies), { notes: zip.notes }]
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
        ...identity, buildAttempt: handoff.buildAttempt, buildManifestSha256: npm.buildManifestSha256, artifacts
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
    console.log(`Verified ${npm.files.length} npm files and ${zip.components.length} ZIP components. Both inventories are partial.`);
}

run().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
