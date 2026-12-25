import { deepStrictEqual, ok, strictEqual, match } from 'node:assert';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import { join, resolve } from 'node:path';
import * as swc from '@swc/core';

type Reply = { result?: number, error?: Error };

const repositoryRoot = resolve(__dirname, '../../../');
const temporaryRoot = join(repositoryRoot, 'tmp');
let fixtureRoot = '';
let workerFile = '';

before(async () => {
    await mkdir(temporaryRoot, { recursive: true });
    fixtureRoot = await mkdtemp(join(temporaryRoot, 'benchmark-worker-'));
    await mkdir(join(fixtureRoot, 'test-data'));
    workerFile = join(fixtureRoot, 'bench-worker.mjs');
    const worker = await swc.transformFile(
        resolve(__dirname, '../bench-worker.ts')
    );
    await writeFile(workerFile, worker.code);
});

after(async () => {
    await rm(fixtureRoot, { recursive: true, force: true });
});

async function fixture(name: string, source: string): Promise<string> {
    const file = join(fixtureRoot, name);
    await writeFile(file, source);
    return file;
}

async function runWorker(testFile: string): Promise<Reply> {
    const worker = new Worker(workerFile, {
        resourceLimits: { stackSizeMb: 20 }
    });
    let timeout: ReturnType<typeof setTimeout>;

    try {
        return await new Promise<Reply>((resolve, reject) => {
            timeout = setTimeout(() => {
                reject(new Error('Benchmark worker did not reply'));
            }, 5000);
            worker.once('message', resolve);
            worker.once('error', reject);
            worker.postMessage({
                testFile,
                size: 7,
                CODE_PATH: repositoryRoot
            });
        });
    } finally {
        clearTimeout(timeout!);
        await worker.terminate();
    }
}

function errorMessage(reply: Reply): string {
    return reply.error instanceof Error ? reply.error.message : String(reply.error);
}

describe('benchmark worker', () => {
    for (const extension of ['ts', 'mts']) {
        it(`runs an ESM .${extension} benchmark with a before hook`, async () => {
            const file = await fixture(`esm #%.${extension}`, `
            export function before(size) {
                return { fileName: 'esm.json', func: () => ({ size }) };
            }
            export default function test({ size, data }) {
                return data?.size === size ? size : -1;
            }
        `);

            strictEqual((await runWorker(file)).result, 7);
        });
    }

    it('runs a CommonJS benchmark export', async () => {
        const file = await fixture('commonjs.cts', `
            module.exports = {
                before: size => ({
                    fileName: 'commonjs.json',
                    func: () => ({ size })
                }),
                default: ({ size, data }) => data?.size === size ? 0 : -1
            };
        `);

        strictEqual((await runWorker(file)).result, 0);
    });

    it('replies when the benchmark has no default function', async () => {
        const file = await fixture('missing-default.mts', 'export const value = 1;');

        match(errorMessage(await runWorker(file)), /must export a default function/);
    });

    it('replies when importing a benchmark throws', async () => {
        const file = await fixture('throws.mts',
            'throw new Error("fixture import failed");');

        match(errorMessage(await runWorker(file)), /fixture import failed/);
    });
});

async function runCLI(
    name: string,
    source: string,
    args: string[] = [],
    env: NodeJS.ProcessEnv = process.env
) {
    const root = join(fixtureRoot, name);
    const runner = join(root, 'test/ts-node-unit-tests');
    for (const dir of ['code', 'tools/libs', 'test/ts-node-unit-tests/benchmarks']) {
        await mkdir(join(root, dir), { recursive: true });
    }
    for (const file of [
        'bench.ts', 'bench-version.ts', 'bench-worker.ts', 'benchmark-publish.ts'
    ]) {
        await copyFile(resolve(__dirname, '..', file), join(runner, file));
    }
    for (const file of ['log.js', 'time.js']) {
        await copyFile(join(repositoryRoot, 'tools/libs', file),
            join(root, 'tools/libs', file));
    }
    await writeFile(join(runner, 'benchmarks/fixture #%.bench.ts'),
        'export const config = { sizes: [1] };\n' + source);

    const result = spawnSync(process.execPath,
        ['--import', 'tsx', join(runner, 'bench.ts'), ...args], {
            cwd: root,
            encoding: 'utf8',
            env,
            timeout: 10000
        });
    strictEqual(result.error, undefined, result.error?.message);
    return {
        result,
        report: join(root, 'tmp/benchmarks/actual/fixture #%.json')
    };
}

describe('benchmark CLI', () => {
    for (const [index, [pattern, selected]] of ([
        ['fixture #%.bench.ts', true],
        ['benchmarks/', true],
        ['not-a-benchmark', false],
        ['.*', false],
        ['[', false],
        ['(a+)+$', false]
    ] as const).entries()) {
        it(`matches --pattern as a literal substring: ${pattern}`, async () => {
            const { result, report } = await runCLI(
                `pattern-${index}`,
                'export default () => 0;',
                ['--pattern', pattern]
            );

            strictEqual(result.status, 0, result.stderr);
            strictEqual(existsSync(report), selected);
        });
    }

    it('completes all iterations when a benchmark returns zero', async () => {
        const { result, report } = await runCLI('zero',
            'export default () => 0;');

        strictEqual(result.status, 0, result.stderr);
        deepStrictEqual(JSON.parse(readFileSync(report, 'utf8'))[0].results,
            Array(15).fill(0));
    });

    for (const [name, source, error] of [
        ['missing-default', '', /must export a default function/],
        ['throw', 'export default () => { throw new Error("benchmark failed"); };',
            /benchmark failed/],
        ['exit', 'export default () => process.exit(0);',
            /worker exited with code 0 before returning a result/]
    ] as const) {
        it(`fails immediately without a timing report: ${name}`, async () => {
            const { result, report } = await runCLI(name, source);

            strictEqual(result.status, 1, result.stderr);
            match(result.stderr, error);
            strictEqual(existsSync(report), false);
        });
    }

    for (const [index, value] of [
        '0', 'null', 'undefined', 'false', '""'
    ].entries()) {
        it(`rejects a falsy thrown value: ${value}`, async () => {
            const { result, report } = await runCLI(`throw-falsy-${index}`,
                `export default () => { throw ${value}; };`);

            strictEqual(result.status, 1, result.stderr);
            strictEqual(existsSync(report), false);
        });
    }

    for (const [index, value] of [
        'undefined', 'null', '"1"', 'NaN', 'Infinity', '-Infinity'
    ].entries()) {
        it(`rejects an invalid result: ${value}`, async () => {
            const { result, report } = await runCLI(`invalid-result-${index}`,
                `export default () => { return ${value}; };`);

            strictEqual(result.status, 1, result.stderr);
            match(result.stderr, /must return a finite number/);
            strictEqual(existsSync(report), false);
        });
    }
});

describe('benchmark version record', () => {
    const passing = 'export default () => 0;';
    const committedAt = '2026-12-01T12:00:00+01:00';
    // Commit hooks run these tests with GIT_* variables, which would point the
    // git commands below at the repository of the commit.
    const env: NodeJS.ProcessEnv = {
        ...Object.fromEntries(Object.entries(process.env)
            .filter(([key]) => !key.startsWith('GIT_'))),
        GIT_AUTHOR_NAME: 'Test',
        GIT_AUTHOR_EMAIL: 'test@example.com',
        GIT_COMMITTER_NAME: 'Test',
        GIT_COMMITTER_EMAIL: 'test@example.com',
        GIT_COMMITTER_DATE: committedAt
    };
    let root = '';
    let master = '';
    let head = '';
    let merge = '';

    function git(...args: string[]): string {
        return execFileSync('git', args, { cwd: root, encoding: 'utf8', env }).trim();
    }

    function readVersion(context: string) {
        return JSON.parse(readFileSync(
            join(root, `tmp/benchmarks/versions/${context}.json`), 'utf8'
        ));
    }

    async function measure(context: string, ...checkout: string[]) {
        git('checkout', '-q', ...checkout);
        const { result } = await runCLI(
            'versions', passing, ['--context', context], env
        );
        strictEqual(result.status, 0, result.stderr);
        return readVersion(context);
    }

    before(async () => {
        root = join(fixtureRoot, 'versions');
        await mkdir(root);
        git('init', '-q');
        const tree = git('write-tree');
        master = git('commit-tree', tree, '-m', 'master');
        head = git('commit-tree', tree, '-m', 'head', '-p', master);
        merge = git('commit-tree', tree, '-m', 'merge', '-p', master, '-p', head);
        // CI fetches a single commit. This file makes git hide its parents.
        await writeFile(join(root, '.git/shallow'), `${master}\n${merge}\n`);
        env.GITHUB_REF = 'refs/pull/7/merge';
        env.GITHUB_SHA = merge;
    });

    it('has the commit, the times and the definition of the reference', async () => {
        const before = new Date().toISOString();
        const { measuredAt: { start, end }, ...version } =
            await measure('base', '-B', 'master', master);
        const after = new Date().toISOString();

        ok(before <= start && start < end && end <= after,
            `${before} <= ${start} < ${end} <= ${after}`);
        deepStrictEqual(version, {
            ref: 'master',
            sha: master,
            committedAt,
            context: {
                harness: 'node-jsdom-bench',
                definitionVersion: 1,
                harnessRevision: master,
                tools: { node: process.versions.node }
            },
            benchmarks: ['fixture #%.bench.ts']
        });
    });

    it('has the ref and the parents of the merge commit of a pull request', async () => {
        const { ref, sha, parents } = await measure('actual', '--detach', merge);

        deepStrictEqual({ ref, sha, parents }, {
            ref: 'refs/pull/7/merge',
            sha: merge,
            parents: [master, head]
        });
    });

    it('is published with the results that it describes', async () => {
        await measure('actual', '--detach', merge);
        const { stdout } = spawnSync(process.execPath,
            ['--import', 'tsx', 'test/ts-node-unit-tests/benchmark-publish.ts'], {
                cwd: root,
                encoding: 'utf8',
                // Never sends these results to a service of the developer
                env: { ...env, PERF_MONITOR_API_URL: '' }
            });
        const payloadFile = join(root, 'tmp/benchmarks/payload.json');
        ok(existsSync(payloadFile), stdout);
        const { versions, results } = JSON.parse(readFileSync(payloadFile, 'utf8'));

        strictEqual(versions.find(({ role }) => role === 'candidate').sha, merge);
        deepStrictEqual(
            results.filter(({ role }) => role === 'candidate')
                .map(({ test, params, samples }) => ({ test, params, samples })),
            [{
                test: 'test/ts-node-unit-tests/benchmarks/fixture #%.bench.ts',
                params: { size: 1 },
                samples: Array(15).fill(0)
            }]
        );
    });

    it('does not give another commit the ref of the pull request', async () => {
        const { ref, sha, parents } = await measure('actual', '--detach', head);

        deepStrictEqual({ ref, sha, parents }, {
            ref: 'HEAD',
            sha: head,
            parents: undefined
        });
    });

    it('covers the benchmarks that finished before one failed', async () => {
        git('checkout', '-q', '-B', 'master', master);
        await mkdir(join(root, 'test/ts-node-unit-tests/benchmarks'), { recursive: true });
        await writeFile(
            join(root, 'test/ts-node-unit-tests/benchmarks/a.bench.ts'),
            'export const config = { sizes: [1] };\n' + passing
        );
        const { result } = await runCLI(
            'versions',
            'export default () => { throw new Error("benchmark failed"); };',
            ['--context', 'partial'],
            env
        );

        strictEqual(result.status, 1, result.stderr);
        ok(existsSync(join(root, 'tmp/benchmarks/partial/a.json')));
        const { sha, benchmarks } = readVersion('partial');
        deepStrictEqual({ sha, benchmarks }, { sha: master, benchmarks: ['a.bench.ts'] });
    });

    it('is left out when git fails, without stopping the benchmarks', async () => {
        const { result, report } = await runCLI(
            'no-git', passing, [], { ...env, GIT_DIR: 'missing' }
        );

        strictEqual(result.status, 0, result.stderr);
        match(result.stdout, /measured version is not recorded/);
        ok(existsSync(report));
        strictEqual(
            existsSync(join(fixtureRoot, 'no-git/tmp/benchmarks/versions')),
            false
        );
    });
});
