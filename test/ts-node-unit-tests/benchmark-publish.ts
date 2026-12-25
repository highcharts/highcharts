import type { BenchResults } from './benchmark.d.ts';

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join, resolve } from 'node:path';

const OUTPUT_PATH = resolve(__dirname, '../../tmp/benchmarks');

/** What the contexts of bench.ts are called in perf-monitor. */
const ROLES = { base: 'reference', actual: 'candidate' };

/** GitHub Actions shows these messages on the checks of the pull request. */
function warn(message: string) {
    console.log(`::warning::perf-monitor: ${message}`);
}

function readJSON(file: string) {
    return JSON.parse(readFileSync(join(OUTPUT_PATH, file), 'utf8'));
}

function readResults(context: string, benchmark: string) {
    const report: BenchResults = readJSON(
        `${context}/${benchmark.replace('.bench.ts', '.json')}`
    );

    return report.map(({ sampleSize, results }) => ({
        suite: 'benchmarks',
        product: benchmark.split('/')[0].toLowerCase(),
        test: `test/ts-node-unit-tests/benchmarks/${benchmark}`,
        metric: 'time',
        params: { size: sampleSize },
        unit: 'ms',
        better: 'lower',
        role: ROLES[context],
        samples: results
    }));
}

function describeSource(measuredAt: { start: string }) {
    const { env } = process;

    if (!env.GITHUB_ACTIONS) {
        return {
            repository: 'highcharts/highcharts',
            workflow: 'local',
            // The same results keep their id when they are published again
            runId: Date.parse(measuredAt.start),
            runAttempt: 1,
            event: 'local'
        };
    }

    const pr = env.GITHUB_REF.match(/^refs\/pull\/(\d+)\//)?.[1];

    return {
        repository: env.GITHUB_REPOSITORY,
        // The file name in owner/name/.github/workflows/file.yml@ref
        workflow: env.GITHUB_WORKFLOW_REF.split('@')[0].split('/').pop(),
        runId: Number(env.GITHUB_RUN_ID),
        runAttempt: Number(env.GITHUB_RUN_ATTEMPT),
        event: env.GITHUB_EVENT_NAME,
        pr: pr ? { number: Number(pr) } : undefined
    };
}

function describeRunner() {
    // Only the runner images of GitHub set these variables
    const { ImageOS, ImageVersion } = process.env;
    const cpus = os.cpus();

    return {
        os: os.type(),
        image: ImageOS ? `${ImageOS} ${ImageVersion}` : undefined,
        cpu: cpus[0].model.trim(),
        cores: cpus.length,
        memoryBytes: os.totalmem()
    };
}

/**
 * Collects the last run of both contexts in payload.json. The format belongs to
 * perf-monitor, which defines it in schemas/payload-1.0.json.
 */
function publish() {
    const versions = [];
    const results = [];

    for (const [context, role] of Object.entries(ROLES)) {
        const versionFile = `versions/${context}.json`;

        if (!existsSync(join(OUTPUT_PATH, versionFile))) {
            warn(`The ${role} is left out, because there is no ${versionFile}. ` +
                'Its benchmarks did not finish, or did not record their version.');
            continue;
        }

        const { benchmarks, ...version } = readJSON(versionFile);

        versions.push({ role, ...version });
        for (const benchmark of benchmarks) {
            results.push(...readResults(context, benchmark));
        }
    }

    if (!versions.length) {
        return;
    }

    const payloadFile = join(OUTPUT_PATH, 'payload.json');

    writeFileSync(payloadFile, JSON.stringify({
        schemaVersion: '1.0',
        source: describeSource(versions[versions.length - 1].measuredAt),
        versions,
        runner: describeRunner(),
        results
    }, undefined, 2));
    console.log(`Payload with ${results.length} results saved at ${payloadFile}`);
}

// Monitoring must never fail the job that it reports on
try {
    publish();
} catch (error) {
    console.error(error);
    warn(error.message);
}
