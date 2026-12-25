import type { BenchResults } from './benchmark.d.ts';

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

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
 * Sends the payload to perf-monitor if its address is set. The service replaces
 * what it already has for the run attempt, so it is safe to try again.
 */
async function send(payload: string, { runId, runAttempt }) {
    const {
        PERF_MONITOR_API_URL: apiUrl,
        PERF_MONITOR_API_KEY: apiKey
    } = process.env;

    if (!apiUrl) {
        return;
    }
    if (!apiKey) {
        // GitHub gives no secrets to the runs of forks and Dependabot
        console.log('Not sent, because PERF_MONITOR_API_KEY is not set');
        return;
    }

    const url = new URL(`api/perf/runs/${runId}/attempts/${runAttempt}`, apiUrl);
    let reason: string;

    for (const delay of [0, 1000, 2000]) {
        await sleep(delay);

        try {
            const response = await fetch(url, {
                method: 'PUT',
                headers: {
                    authorization: `Bearer ${apiKey}`,
                    'content-type': 'application/json'
                },
                body: payload,
                // The answer of a login page would look like success
                redirect: 'manual',
                signal: AbortSignal.timeout(10000)
            });

            if (response.ok) {
                console.log(`Sent to ${url}`);
                return;
            }

            // A proxy in front of the service does not answer with JSON
            const { message = 'no reason given' } =
                await response.json().catch(() => ({}));

            reason = `The service answered ${response.status}: ${message}`;
            if (response.status < 500 && response.status !== 429) {
                break;
            }
        } catch ({ name, cause }) {
            // The message is only "fetch failed", or it quotes an invalid key
            reason = cause?.message || cause?.code || name;
        }
    }

    warn(`Could not send the results. ${reason}`);
}

/**
 * Collects the last run of both contexts in payload.json, and sends it. The
 * format belongs to perf-monitor, which defines it in schemas/payload-1.0.json.
 */
async function publish() {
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

    const source = describeSource(versions[versions.length - 1].measuredAt);
    const payload = JSON.stringify({
        schemaVersion: '1.0',
        source,
        versions,
        runner: describeRunner(),
        results
    }, undefined, 2);
    const payloadFile = join(OUTPUT_PATH, 'payload.json');

    writeFileSync(payloadFile, payload);
    console.log(`Payload with ${results.length} results saved at ${payloadFile}`);
    await send(payload, source);
}

// Monitoring must never fail the job that it reports on
publish().catch(error => {
    console.error(error);
    warn(error.message);
});
