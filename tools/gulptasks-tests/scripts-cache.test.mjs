import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

import cache from '../gulptasks/lib/scripts-cache.js';
import processLib from '../libs/process.js';
import compiler from '../libs/typescript.js';
import { shouldBuild } from '../../tests/setup-build-utils.mts';
import '../gulptasks/scripts.js';

const require = createRequire(import.meta.url);
const gulp = require('gulp');
const yargs = require('yargs');

function useBuildFixture(t) {
    const cwd = process.cwd();
    const root = fs.mkdtempSync(join(tmpdir(), 'hc scripts cache '));
    t.after(() => {
        process.chdir(cwd);
        fs.rmSync(root, { recursive: true, force: true });
    });

    process.chdir(root);
    for (const directory of ['css', 'gfx', 'js', 'node_modules']) {
        fs.mkdirSync(directory);
    }

    const past = new Date('2000-01-01');
    function writeInput(file, content) {
        fs.mkdirSync(dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
        fs.utimesSync(file, past, past);
    }

    for (const file of [
        'package.json',
        'package-lock.json',
        '.npmrc',
        'tools/libs/typescript.js',
        'tools/gulptasks/scripts-ts.js',
        'tools/gulptasks/scripts-es5.js',
        'tools/gulptasks/scripts-watch.js',
        'ts/source.ts'
    ]) {
        writeInput(file, 'initial');
    }

    const argv = { product: 'Highcharts', force: false, assembler: false };
    t.mock.getter(yargs, 'argv', () => argv);
    t.mock.method(processLib, 'isRunning', () => false);
    function run() {
        return gulp.task('scripts')();
    }
    function check(output, product = argv.product) {
        return shouldBuild(root, product, join(root, output), [join(root, 'ts/source.ts')]);
    }

    return { argv, check, root, run, writeInput };
}

test('Gulp rebuilds on compiler and mode changes and retries after failure', async t => {
    const { argv, check, root, run, writeInput } = useBuildFixture(t);
    const output = 'code/highcharts.src.js';
    const buildInfo = 'code/es-modules/tsconfig.tsbuildinfo';
    const native = compiler.getCompiler();
    const legacy = compiler.getCompiler(true);
    let nativeVersion = native.version;
    let fail = false;
    let runs = 0;
    let reusedBuildInfo = false;

    t.mock.method(compiler, 'getCompiler', useLegacy => (useLegacy ? legacy : {
        ...native,
        version: nativeVersion
    }));
    t.mock.method(gulp, 'series', () => callback => {
        runs++;
        reusedBuildInfo = fs.existsSync(buildInfo);
        writeInput(buildInfo, 'compiler state');
        writeInput(output, 'built result');
        callback(fail ? new Error('build failed') : null);
    });

    writeInput(buildInfo, 'stale state before first build');
    assert.ok(check(output));
    await run();
    assert.equal(reusedBuildInfo, false);
    assert.equal(runs, 1);
    assert.equal(check(output), false);
    await run();
    assert.equal(runs, 1);

    nativeVersion = '7.1.2-test';
    assert.ok(check(output));
    fail = true;
    await assert.rejects(run(), /build failed/u);
    assert.equal(reusedBuildInfo, false);
    assert.equal(cache.readBuildCache(root, argv.product), null);
    assert.ok(check(output));

    fail = false;
    await run();
    assert.equal(reusedBuildInfo, false);
    assert.equal(runs, 3);
    assert.equal(check(output), false);
    await run();
    assert.equal(runs, 3);

    nativeVersion = native.version;
    assert.ok(check(output));
    await run();
    assert.equal(reusedBuildInfo, false);
    assert.equal(runs, 4);
    assert.equal(check(output), false);
    await run();
    assert.equal(runs, 4);

    argv.assembler = true;
    await run();
    assert.equal(cache.readBuildCache(root, argv.product).inputs.mode, 'assembler');
    assert.ok(check(output));
    argv.assembler = false;
    await run();
    assert.equal(reusedBuildInfo, false);
    assert.equal(runs, 6);
    await run();
    assert.equal(runs, 6);

    argv.force = true;
    fail = true;
    await assert.rejects(run(), /build failed/u);
    assert.equal(cache.readBuildCache(root, argv.product), null);
    argv.force = false;
    fail = false;
    await run();
    assert.equal(runs, 8);
    assert.equal(check(output), false);
});

test('Playwright products reject restored timestamps for lock and routing changes', async t => {
    const { argv, check, run, writeInput } = useBuildFixture(t);
    const outputs = {
        Grid: 'code/grid/grid-pro.src.js',
        Dashboards: 'code/dashboards/dashboards.src.js'
    };
    t.mock.method(gulp, 'series', () => callback => {
        writeInput(outputs[argv.product], 'built result');
        callback();
    });

    for (const product of Object.keys(outputs)) {
        argv.product = product;
        await run();
    }

    for (const input of ['package-lock.json', 'tools/gulptasks/scripts-ts.js']) {
        for (const content of ['changed', 'initial']) {
            writeInput(input, content);
            for (const [product, output] of Object.entries(outputs)) {
                argv.product = product;
                assert.equal(fs.statSync(input).mtimeMs, fs.statSync(output).mtimeMs);
                assert.ok(check(output));
                await run();
                assert.equal(check(output), false);
            }
        }
    }
});
