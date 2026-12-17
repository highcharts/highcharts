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
    if (!reported.has(launcher)) {
        log.message(`Using TypeScript ${version} (${launcher})`);
        reported.add(launcher);
    }
    return processLib.execFile(process.execPath, [launcher, ...args], options);
}

module.exports = { getCompiler, runCompiler };
