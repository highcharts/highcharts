/*
 * Copyright (C) Highsoft AS
 */

const gulp = require('gulp');
const { rmSync } = require('node:fs');
const {
    forgetBuild,
    getBuildInputs,
    hasMatchingBuildInputs,
    readBuildCache,
    rememberBuild
} = require('./lib/scripts-cache');

require('./grid/deprecated-options');

/* *
 *
 *  Functions
 *
 * */

/**
 * Captures the checked source and output directories.
 *
 * @return {string[]} Directory hashes
 */
function getBuildHashes() {
    const { getDirectoryHash } = require('../libs/fs');
    const { removeComments } = require('./lib/string');

    return [
        getDirectoryHash('code', true, removeComments),
        getDirectoryHash('css', true, removeComments),
        getDirectoryHash('gfx'),
        getDirectoryHash('js', true, removeComments),
        getDirectoryHash('ts', true)
    ];
}

/* *
 *
 *  Tasks
 *
 * */

/**
 * The "gulp scripts" task.
 *
 * @return {Promise<void>}
 *         Promise to keep
 */
async function task() {

    const argv = require('yargs').argv;
    const fsLib = require('../libs/fs');
    const gulpLib = require('./lib/gulp');
    const logLib = require('../libs/log');
    const processLib = require('../libs/process');
    const utils = require('./utils');

    if (!utils.validateProduct(argv.product)) {
        return;
    }

    if (processLib.isRunning('scripts-watch')) {
        logLib.warn('Running watch process detected. Skipping task...');
        if (argv.force) {
            processLib.isRunning('scripts-watch', false, true);
        } else {
            return;
        }
    }

    if (argv.debug && !argv.force) {
        logLib.warn('Skipping task in debug mode...');
        return;
    }

    const root = process.cwd();
    const product = argv.product || 'Highcharts';
    const inputs = getBuildInputs(root, product, Boolean(argv.assembler));
    const cache = readBuildCache(root, product);
    const matches = hasMatchingBuildInputs(cache, inputs);

    if (!argv.assembler && !argv.force && !argv.clear && matches &&
        !processLib.isRunning('scripts_incomplete') &&
        getBuildHashes().every((hash, index) => hash === cache.hashes?.[index])
    ) {
        logLib.success('✓ Sources and toolchain match the last successful build.');
        logLib.message(
            'Hint: Run the `scripts-watch` task to watch the js ' +
            'and ts directories.'
        );
        return;
    }

    // Failed builds can modify output before returning an error.
    forgetBuild(root, product);
    processLib.isRunning('scripts_incomplete', true, true);

    try {
        if (argv.clear) {
            for (const otherProduct of ['Highcharts', 'Grid', 'Dashboards']) {
                forgetBuild(root, otherProduct);
            }
            fsLib.deleteDirectory('code');
        }
        if (product === 'Highcharts' && !matches) {
            rmSync('code/es-modules/tsconfig.tsbuildinfo', { force: true });
        }

        const taskNames = argv.assembler ?
            [
                'scripts-ts',
                'scripts-es5',
                'scripts-js',
                'scripts-code',
                'scripts-css'
            ] :
            [
                'scripts-css',
                'scripts-ts',
                'scripts-webpack',
                'scripts-code'
            ];

        if (product === 'Grid') {
            taskNames.unshift('grid/deprecated-options');
        }

        await gulpLib.run(...taskNames);
        rememberBuild(root, product, { inputs, hashes: getBuildHashes() });
    } finally {
        processLib.isRunning('scripts_incomplete', false, true);
    }
}

gulp.task('scripts', task);
