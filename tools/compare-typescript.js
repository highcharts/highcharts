/*
 * Copyright (C) Highsoft AS
 */

// Temporary CI comparison. No build or distribution task imports this file.
const assert = require('node:assert/strict');
const { execFileSync, fork, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const {
    copyFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync
} = require('node:fs');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const { basename, dirname, join, relative, resolve } = require('node:path');
const { parseArgs } = require('node:util');
const ts = require('typescript');
const { FOLDER_NAMES_WHITELIST, TEST_FOLDER } = require('./gulptasks/lint-dts');
const { resolveTsgoBinary, typecheckSamples } = require('./gulptasks/typecheck-samples');
const log = require('./libs/log');

const legacy = require.resolve('typescript/bin/tsc');
const legacyVersion = '6.0.3';
const candidateVersion = '7.1.1-rc';

function installCandidate(directory) {
    copyFileSync('.npmrc', join(directory, '.npmrc'));
    const args = [
        'install', '--prefix', directory, '--no-save', '--no-audit',
        `typescript@${candidateVersion}`
    ];

    // Windows npm.cmd requires a shell. Use the npm CLI bundled with Node.
    if (process.platform === 'win32') {
        args.unshift(join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'));
    }
    execFileSync(process.platform === 'win32' ? process.execPath : 'npm', args, {
        cwd: directory,
        stdio: 'inherit'
    });

    const manifest = join(directory, 'node_modules/typescript/package.json');
    return join(dirname(manifest), require(manifest).bin.tsc);
}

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

function compareProjects(directory, candidate) {
    const folders = readdirSync(TEST_FOLDER, { withFileTypes: true })
        .filter(entry => entry.isDirectory()).map(entry => entry.name);
    assert.deepEqual(folders.sort(), [...FOLDER_NAMES_WHITELIST].sort());
    const projects = [
        'ts', 'ts/masters-grid', 'ts/masters-dashboards',
        ...folders.map(folder => join(TEST_FOLDER, folder))
    ];
    log.message(`Checking three modern projects and ${folders.length} declaration fixtures.`);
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

function compareDemos(candidate) {
    const manifest = require.resolve('@typescript/native-preview/package.json');
    const preview = join(dirname(manifest), require(manifest).bin.tsgo);
    verifyVersion(preview, require(manifest).version);

    const expected = [];
    for (const product of ['highcharts', 'stock', 'maps', 'gantt']) {
        const config = resolve(`samples/tsconfig.${product}.json`);
        const parsed = ts.getParsedCommandLineOfConfigFile(config, {}, {
            ...ts.sys,
            onUnRecoverableConfigFileDiagnostic(error) {
                throw new Error(ts.flattenDiagnosticMessageText(error.messageText, '\n'));
            }
        });
        const demos = parsed.fileNames.filter(file => basename(file) === 'demo.ts');
        assert.ok(demos.length, `No demos for ${product}`);
        log.message(`${product}: ${demos.length} demos`);
        expected.push(...demos.map(file => relative('.', file)));
    }

    return compare({ preview, candidate }, launcher => {
        const tsgo = resolveTsgoBinary({ HIGHCHARTS_TYPECHECK_TSGO: launcher });
        assert.equal(tsgo?.args[0], launcher);
        const checked = [];
        typecheckSamples({}, {
            tsgo,
            onDemo(file, result) {
                assert.equal(result.launcher, launcher, file);
                if (result.error) {
                    throw result.error;
                }
                assert.equal(result.signal, null, file);
                checked.push(relative('.', file));
            }
        });
        assert.deepEqual(checked.sort(), expected.sort());
    });
}

function runComparison({ directory, smoke }) {
    const candidate = installCandidate(directory);
    assert.equal(ts.version, legacyVersion);
    const workspace = createRequire(resolve('tests/package.json'));
    assert.equal(workspace('typescript').version, legacyVersion);
    assert.equal(workspace.resolve('typescript/bin/tsc'), legacy);
    log.message('Root and tests workspace TypeScript API', ts.version);
    verifyVersion(legacy, legacyVersion);
    verifyVersion(candidate, candidateVersion);
    checkFixture(directory, [legacy, candidate]);
    if (!smoke) {
        const failed = [
            ...compareProjects(directory, candidate),
            ...compareDemos(candidate).map(name => `demos (${name})`)
        ];
        if (failed.length) {
            throw new Error(`TypeScript comparison failed for ${failed.join(', ')}`);
        }
        log.success('All projects and demos passed without diagnostics.');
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
Run after npm ci from the repository root. Installs the pinned RC temporarily.
--smoke checks versions, paths with spaces and positive/negative type fixtures.
The full comparison also requires gulp scripts --force, gulp jsdoc-dts,
gulp scripts --product Grid --force and gulp scripts --product Dashboards --force.`);
        return;
    }

    // Synchronous compiler calls block signal handling. Let the parent stop
    // the entire comparison tree before removing its temporary files.
    const windows = process.platform === 'win32';
    const signals = windows ? ['SIGINT', 'SIGTERM', 'SIGBREAK'] : ['SIGINT', 'SIGTERM'];
    let child, cancelled;
    function cancel(signal) {
        if (cancelled || !child.pid) {
            return;
        }
        cancelled = signal === 'SIGTERM' ? 143 : 130;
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

    const directory = mkdtempSync(join(tmpdir(), 'Highcharts TS comparison '));
    try {
        child = fork(__filename, ['--worker'], {
            detached: !windows,
            env: { ...process.env, TMPDIR: directory, TMP: directory, TEMP: directory }
        });
        for (const signal of signals) {
            process.on(signal, cancel);
        }
        child.send({ directory, smoke: values.smoke });
        const [status] = await once(child, 'close');
        process.exitCode = cancelled ?? status ?? 1;
    } finally {
        for (const signal of signals) {
            process.off(signal, cancel);
        }
        rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
    }
}

if (require.main === module) {
    if (process.send && process.argv[2] === '--worker') {
        process.once('message', runComparison);
    } else {
        main();
    }
}

module.exports = { compareDemos };
