import { deepStrictEqual, match, ok, strictEqual } from 'node:assert';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { json } from 'node:stream/consumers';
import { after, before, describe, it } from 'node:test';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

// These tests also run in GitHub Actions, which sets the same variables, and
// on machines that are set up to send real results to a service.
const baseEnv = Object.fromEntries(Object.entries(process.env)
    .filter(([key]) => !/^(GITHUB_|Image|PERF_MONITOR_)/.test(key)));

const pullRequest = {
    GITHUB_ACTIONS: 'true',
    GITHUB_EVENT_NAME: 'pull_request',
    GITHUB_REF: 'refs/pull/25788/merge',
    GITHUB_REPOSITORY: 'highcharts/highcharts',
    GITHUB_RUN_ATTEMPT: '2',
    GITHUB_RUN_ID: '49569346466',
    GITHUB_WORKFLOW_REF: 'highcharts/highcharts/.github/workflows/' +
        'grid-benchmark.yml@refs/pull/25788/merge',
    ImageOS: 'ubuntu26',
    ImageVersion: '20261129.15.1'
};

// The Grid benchmark run 49569346466, with three iterations of the smallest
// sizes. It is older than the version records, so these are made by hand from
// its log.
const reference = {
    ref: 'master',
    sha: '1dd3bf67e722ce83bea42eff7e0060ba59588afd',
    committedAt: '2026-12-15T09:46:23Z',
    context: {
        harness: 'node-jsdom-bench',
        definitionVersion: 1,
        harnessRevision: '1dd3bf67e722ce83bea42eff7e0060ba59588afd',
        tools: { node: '26.13.1' }
    },
    measuredAt: { start: '2026-12-15T15:00:09Z', end: '2026-12-15T15:01:09Z' }
};
const candidate = {
    ref: 'refs/pull/25788/merge',
    sha: '11ec8f0513ed3cda96e8677a9f76d89cc5fa1ad0',
    parents: [
        'bfe898ea34ecd6160b9261531c978d6361a5eb2b',
        'f4013232f4bad701c6ab9a30c29473f72db5a235'
    ],
    context: {
        harness: 'node-jsdom-bench',
        definitionVersion: 1,
        harnessRevision: '11ec8f0513ed3cda96e8677a9f76d89cc5fa1ad0',
        tools: { node: '26.13.1' }
    },
    measuredAt: { start: '2026-12-15T15:02:36Z', end: '2026-12-15T15:03:37Z' }
};
const benchmarks = ['Grid/Grid-render.bench.ts', 'Grid/Grid-update.bench.ts'];
const run = {
    'versions/base.json': { ...reference, benchmarks },
    'versions/actual.json': { ...candidate, benchmarks },
    'base/Grid/Grid-render.json': [
        { sampleSize: 1000, results: [80.8686879999999, 74.95412400000009, 71.21973600000001] },
        { sampleSize: 10000, results: [73.86590499999966, 73.80800900000031, 73.52742200000102] }
    ],
    'base/Grid/Grid-update.json': [
        { sampleSize: 1000, results: [8.321068999997806, 7.4550189999972645, 8.009023999999044] }
    ],
    'actual/Grid/Grid-render.json': [
        { sampleSize: 1000, results: [92.174712, 76.99062499999991, 76.10670000000005] },
        { sampleSize: 10000, results: [74.03637799999979, 81.07441800000015, 72.83612799999901] }
    ],
    'actual/Grid/Grid-update.json': [
        { sampleSize: 1000, results: [8.239262999999482, 7.823084000003291, 8.159333999999944] }
    ]
};

let fixtureRoot = '';

before(async () => {
    const temporaryRoot = resolve(__dirname, '../../../tmp');
    await mkdir(temporaryRoot, { recursive: true });
    fixtureRoot = await mkdtemp(join(temporaryRoot, 'benchmark-publish-'));
});

after(async () => {
    await rm(fixtureRoot, { recursive: true, force: true });
});

/** Runs the publisher in a folder of its own, with the files in tmp/benchmarks. */
async function publish(
    name: string,
    files: Record<string, unknown>,
    env: Record<string, string> = pullRequest
) {
    const root = join(fixtureRoot, name);
    const script = join(root, 'test/ts-node-unit-tests/benchmark-publish.ts');
    const payloadFile = join(root, 'tmp/benchmarks/payload.json');

    await mkdir(dirname(script), { recursive: true });
    await copyFile(resolve(__dirname, '../benchmark-publish.ts'), script);
    for (const [file, content] of Object.entries(files)) {
        const path = join(root, 'tmp/benchmarks', file);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, JSON.stringify(content));
    }

    // Rejects on a nonzero exit code, which would fail the job
    const { stdout } = await promisify(execFile)(process.execPath,
        ['--import', 'tsx', script], {
            cwd: root,
            env: { ...baseEnv, ...env },
            timeout: 10000
        });

    return {
        payload: existsSync(payloadFile) ?
            JSON.parse(readFileSync(payloadFile, 'utf8')) :
            undefined,
        warnings: stdout.match(/^::warning::.*/gm) ?? []
    };
}

// Status and body as the real service sent them
const stored = [201,
    '{"runId":49569346466,"runAttempt":2,"replaced":false,"results":6,"newSeries":3}'];
const rejected = [400, '{"statusCode":400,"error":"Bad Request","message":"results/0: ' +
    'benchmarks measured with node-jsdom-bench definition 2 is not an active definition"}'];

/**
 * Publishes to a stand-in for perf-monitor that gives these answers in turn and
 * repeats the last one. For null it closes the connection. Without any answers
 * it is switched off.
 */
async function publishTo(
    name: string,
    answers: readonly (readonly any[])[],
    env = {}
) {
    const requests = [];
    const service = createServer(async (request, response) => {
        const answer = answers[Math.min(requests.length, answers.length - 1)];

        requests.push({
            method: request.method,
            url: request.url,
            authorization: request.headers.authorization,
            contentType: request.headers['content-type'],
            payload: await json(request)
        });
        if (!answer) {
            request.socket.destroy();
            return;
        }
        const [status, body, headers] = answer;
        response.writeHead(status, headers).end(body);
    });

    service.listen(0, '127.0.0.1');
    await once(service, 'listening');
    const { port } = service.address() as AddressInfo;
    if (!answers.length) {
        service.close();
    }

    try {
        const published = await publish(name, run, {
            ...pullRequest,
            // On Windows this name has two addresses, and when both of them
            // refuse the connection, the error has no message
            PERF_MONITOR_API_URL: `http://localhost:${port}`,
            PERF_MONITOR_API_KEY: 'tests-only-key',
            ...env
        });
        return { ...published, requests };
    } finally {
        service.close();
    }
}

function result(role: string, benchmark: string, size: number, samples: number[]) {
    return {
        suite: 'benchmarks',
        product: 'grid',
        test: `test/ts-node-unit-tests/benchmarks/Grid/${benchmark}.bench.ts`,
        metric: 'time',
        params: { size },
        unit: 'ms',
        better: 'lower',
        role,
        samples
    };
}

describe('benchmark publisher', () => {
    it('collects the results of a pull request', async () => {
        const { payload, warnings } = await publish('pull-request', run);
        const { runner, ...rest } = payload;

        deepStrictEqual(rest, {
            schemaVersion: '1.0',
            source: {
                repository: 'highcharts/highcharts',
                workflow: 'grid-benchmark.yml',
                runId: 49569346466,
                runAttempt: 2,
                event: 'pull_request',
                pr: { number: 25788 }
            },
            versions: [
                { role: 'reference', ...reference },
                { role: 'candidate', ...candidate }
            ],
            results: [
                result('reference', 'Grid-render', 1000, [80.8686879999999, 74.95412400000009, 71.21973600000001]),
                result('reference', 'Grid-render', 10000, [73.86590499999966, 73.80800900000031, 73.52742200000102]),
                result('reference', 'Grid-update', 1000, [8.321068999997806, 7.4550189999972645, 8.009023999999044]),
                result('candidate', 'Grid-render', 1000, [92.174712, 76.99062499999991, 76.10670000000005]),
                result('candidate', 'Grid-render', 10000, [74.03637799999979, 81.07441800000015, 72.83612799999901]),
                result('candidate', 'Grid-update', 1000, [8.239262999999482, 7.823084000003291, 8.159333999999944])
            ]
        });
        strictEqual(runner.image, 'ubuntu26 20261129.15.1');
        ok(runner.os && runner.cpu && runner.cores > 0 && runner.memoryBytes > 0,
            JSON.stringify(runner));
        deepStrictEqual(warnings, []);
    });

    it('has no pull request in a manual run', async () => {
        const { payload } = await publish('manual', run, {
            ...pullRequest,
            GITHUB_EVENT_NAME: 'workflow_dispatch',
            GITHUB_REF: 'refs/heads/master'
        });

        strictEqual(payload.source.event, 'workflow_dispatch');
        strictEqual('pr' in payload.source, false);
    });

    it('identifies a local run by the start of its measurement', async () => {
        const { payload } = await publish('local', run, {});

        deepStrictEqual(payload.source, {
            repository: 'highcharts/highcharts',
            workflow: 'local',
            runId: Date.UTC(2026, 11, 15, 15, 2, 36),
            runAttempt: 1,
            event: 'local'
        });
        strictEqual('image' in payload.runner, false);
    });

    it('skips the results of an earlier run', async () => {
        const { payload } = await publish('earlier-run', {
            ...run,
            'actual/Stock/Stock-Base.json': [{ sampleSize: 1000, results: [1] }]
        });

        strictEqual(payload.results.length, 6);
    });

    it('leaves out a role whose version is not recorded', async () => {
        const { 'versions/base.json': _, ...files } = run;
        const { payload, warnings } = await publish('no-reference', files);

        deepStrictEqual(payload.versions, [{ role: 'candidate', ...candidate }]);
        deepStrictEqual(payload.results.map(({ role }) => role),
            ['candidate', 'candidate', 'candidate']);
        strictEqual(warnings.length, 1);
        match(warnings[0], /reference/);
    });

    it('only warns when there is nothing to publish', async () => {
        const { payload, warnings } = await publish('nothing', {});

        strictEqual(payload, undefined);
        strictEqual(warnings.length, 2);
    });

    it('only warns when a result file is missing', async () => {
        const { 'base/Grid/Grid-update.json': _, ...files } = run;
        const { payload, warnings } = await publish('missing-file', files);

        strictEqual(payload, undefined);
        strictEqual(warnings.length, 1);
        match(warnings[0], /Grid-update\.json/);
    });

    it('sends the payload to the address of its run attempt', async () => {
        const { payload, requests, warnings } = await publishTo('sent', [stored]);

        deepStrictEqual(requests, [{
            method: 'PUT',
            url: '/api/perf/runs/49569346466/attempts/2',
            authorization: 'Bearer tests-only-key',
            contentType: 'application/json',
            payload
        }]);
        deepStrictEqual(warnings, []);
    });

    it('tries again after a lost connection and a busy service', async () => {
        const { requests, warnings } = await publishTo('retries',
            [null, [429, 'Too Many Requests'], stored]);

        strictEqual(requests.length, 3);
        deepStrictEqual(warnings, []);
    });

    for (const [problem, answers, attempts, reason] of [
        ['rejects the payload', [rejected], 1, /400: results\/0: .* is not an active definition$/],
        ['redirects to a login page',
            [[302, '', { location: '/login' }], [200, '<html>Sign in</html>']], 1, /302/],
        ['stays unavailable', [[502, '<html>Bad Gateway</html>']], 3, /502: no reason given$/],
        ['is switched off', [], 0, /ECONNREFUSED/]
    ] as const) {
        it(`warns with the reason when the service ${problem}`, async () => {
            const { requests, warnings } = await publishTo(problem, answers);

            strictEqual(requests.length, attempts);
            strictEqual(warnings.length, 1);
            match(warnings[0], reason);
        });
    }

    it('sends nothing without a key, as in the runs of forks', async () => {
        const { payload, requests, warnings } = await publishTo('no-key', [stored],
            { PERF_MONITOR_API_KEY: '' });

        ok(payload);
        deepStrictEqual(requests, []);
        deepStrictEqual(warnings, []);
    });
});
