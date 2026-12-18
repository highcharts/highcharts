/*
 * Copyright (C) Highsoft AS
 */

// Compare the installed compilers with isolated incremental state.
const assert = require('node:assert/strict');
const { execFileSync, fork, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const {
    copyFileSync, mkdtempSync, rmSync, writeFileSync
} = require('node:fs');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { parseArgs } = require('node:util');
const { getCompiler } = require('./libs/typescript');
const log = require('./libs/log');

const legacy = getCompiler(true).launcher;
const candidate = getCompiler().launcher;
const legacyVersion = '6.0.3';
const candidateVersion = '7.1.2';

function verifyVersion(launcher, expected) {
    const version = execFileSync(process.execPath, [launcher, '--version'], {
        encoding: 'utf8'
    }).trim();
    log.message(launcher, version);
    assert.equal(version, `Version ${expected}`);
}

function compile(launcher, project, { buildInfo, expectInvalid } = {}) {
    const result = spawnSync(process.execPath, [
        launcher, '--pretty', 'false', '--noEmit', '-p', project,
        ...(buildInfo ? ['--tsBuildInfoFile', buildInfo] : [])
    ], { encoding: 'utf8' });
    if (result.error) {
        throw result.error;
    }
    assert.equal(result.signal, null, launcher);
    const output = (result.stdout + result.stderr).trim();
    if (expectInvalid) {
        assert.ok(result.status > 0, 'Compiler accepted an invalid assignment');
        assert.match(output, /fixture\.ts\(\d+,\d+\): error TS2322:[^\n]+$/u);
        return;
    }
    if (result.status || output) {
        throw new Error(`${project} (exit ${result.status})\n${output}`);
    }
}

function checkFixture(directory, launchers) {
    copyFileSync('ts/Shared/Types.d.ts', join(directory, 'Types.d.ts'));
    writeFileSync(join(directory, 'tsconfig.json'), JSON.stringify({
        compilerOptions: { strict: true, types: [], target: 'ES2020' },
        files: ['fixture.ts']
    }));
    const file = join(directory, 'fixture.ts');
    const fixture = `
        import type { MakeOptional } from './Types';
        type Variant = { kind: 'a', a: string } | { kind: 'b', b: number };
        type Input = MakeOptional<Variant & { id: number }, 'id'>;
        const inputs: Input[] = [{ kind: 'a', a: '' }, { kind: 'b', b: 1 }];
        for (const input of inputs) {
            if (input.kind === 'a') {
                input.a.toUpperCase();
                // @ts-expect-error Only the other variant has b.
                input.b;
            } else {
                input.b.toFixed();
                // @ts-expect-error Only the other variant has a.
                input.a;
            }
        }
    `;
    writeFileSync(file, fixture);
    for (const launcher of launchers) {
        compile(launcher, directory);
    }
    writeFileSync(file, fixture + '\nconst invalid: number = "wrong";');
    for (const launcher of launchers) {
        compile(launcher, directory, { expectInvalid: true });
    }
    log.message('Both compilers passed MakeOptional and rejected the invalid assignment.');
}

// Run both sides even on a type error so the log shows which diagnostics changed.
function compare(inputs, check) {
    const failed = [];
    for (const [name, launcher] of Object.entries(inputs)) {
        const started = log.starting(name);
        try {
            check(launcher, name);
        } catch (error) {
            log.failure(name, error.message);
            failed.push(name);
        } finally {
            log.finished(name, started);
        }
    }
    return failed;
}

function compareProjects(directory) {
    const projects = ['ts', 'ts/masters-grid', 'ts/masters-dashboards'];
    return projects.flatMap(project => {
        log.message(project);
        const failed = compare({ legacy, candidate }, (launcher, name) => {
            // Only Core is composite. Never read or update the build's own cache.
            const buildInfo = project === 'ts' && join(directory, name + '.tsbuildinfo');
            compile(launcher, project, { buildInfo });
        });
        return failed.map(name => `${project} (${name})`);
    });
}

function runComparison({ directory, smoke }) {
    const workspace = createRequire(resolve('tests/package.json'));
    for (const load of [require, workspace]) {
        assert.equal(load('typescript').version, legacyVersion);
        assert.equal(typeof load('typescript').createProgram, 'function');
        for (const pkg of ['typescript', '@typescript/native']) {
            assert.equal(load.resolve(pkg + '/package.json'), require.resolve(pkg + '/package.json'));
        }
    }
    log.message('Root and tests workspace TypeScript API', legacyVersion);
    verifyVersion(legacy, legacyVersion);
    verifyVersion(candidate, candidateVersion);
    checkFixture(directory, [legacy, candidate]);
    if (!smoke) {
        const failed = compareProjects(directory);
        if (failed.length) {
            throw new Error(`TypeScript comparison failed for ${failed.join(', ')}`);
        }
        log.success('Both compilers passed all three modern projects.');
    }
}

async function main() {
    const { values } = parseArgs({
        options: {
            help: { type: 'boolean' },
            smoke: { type: 'boolean' }
        }
    });
    if (values.help) {
        log.message(`Usage: node tools/compare-typescript.js [--smoke]
Run after npm ci from the repository root. Checks both installed compilers.
--smoke checks versions, paths with spaces and positive/negative type fixtures.
The full comparison also typechecks Core, Grid and Dashboards without emitting files.`);
        return;
    }

    // Synchronous compiler calls block signal handling. Let the parent stop
    // the entire comparison tree before removing its temporary files.
    const windows = process.platform === 'win32';
    const exitCodes = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 };
    if (windows) {
        exitCodes.SIGBREAK = 130;
    }
    const signals = Object.keys(exitCodes);
    let child, cancelled, directory;
    function cancel(signal) {
        if (cancelled || !child?.pid) {
            return;
        }
        cancelled = exitCodes[signal];
        try {
            if (windows) {
                execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F']);
            } else {
                process.kill(-child.pid, 'SIGKILL');
            }
        } catch (error) {
            // The process group may already have exited.
            if (error.code !== 'ESRCH') {
                log.failure('Stopping comparison', error.message);
                child.kill();
            }
        }
    }

    // A signal during fork must not leave a detached worker or temporary files.
    for (const signal of signals) {
        process.on(signal, cancel);
    }
    try {
        directory = mkdtempSync(join(tmpdir(), 'Highcharts TS comparison '));
        child = fork(__filename, ['--worker'], {
            detached: !windows,
            env: { ...process.env, TMPDIR: directory, TMP: directory, TEMP: directory }
        });
        child.send({ directory, smoke: values.smoke });
        const [status] = await once(child, 'close');
        process.exitCode = cancelled ?? status ?? 1;
    } finally {
        if (directory) {
            rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
        }
        for (const signal of signals) {
            process.off(signal, cancel);
        }
    }
}

if (require.main === module) {
    if (process.send && process.argv[2] === '--worker') {
        process.once('message', runComparison);
    } else {
        main();
    }
}
