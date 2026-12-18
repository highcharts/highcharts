/*
 * Copyright (C) Highsoft AS
 */

const { existsSync } = require('node:fs');
const { dirname, join } = require('node:path');
const log = require('./log');
const processLib = require('./process');

// Both packages export their manifest, but not their CLI subpaths.
function getCompiler(legacy = false) {
    const file = legacy ?
        require.resolve('typescript/package.json') :
        require.resolve('@typescript/native/package.json');
    const { bin, version } = require(file);
    const launcher = join(dirname(file), legacy ? bin.tsc6 : bin.tsc);
    if (!existsSync(launcher)) {
        throw new Error(`Missing TypeScript launcher at ${launcher}. Run npm ci.`);
    }
    // The compatibility wrapper's version differs from the compiler it loads.
    return { launcher, version: legacy ? require('typescript').version : version };
}

const reported = new Set();

function runCompiler(args, legacy = false, options = {}) {
    const { launcher, version } = getCompiler(legacy);
    let executable = launcher;
    if (!legacy && args.includes('--watch')) {
        // The Windows launcher spawns tsc.exe synchronously. Use the launcher's
        // own resolver so aborting the watcher stops the actual compiler.
        const { default: getExePath } = require(join(dirname(launcher), '../lib/getExePath.js'));
        executable = getExePath({
            fs: require('node:fs'),
            module: require('node:module'),
            path: require('node:path'),
            url: require('node:url')
        });
    }
    if (!reported.has(executable)) {
        log.message(`Using TypeScript ${version} (${executable})`);
        reported.add(executable);
    }
    return executable === launcher ?
        processLib.execFile(process.execPath, [launcher, ...args], options) :
        processLib.execFile(executable, args, options);
}

module.exports = { getCompiler, runCompiler };
