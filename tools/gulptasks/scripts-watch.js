/*
 * Copyright (C) Highsoft AS
 */

const gulp = require('gulp');
const { forgetBuild } = require('./lib/scripts-cache');

/* *
 *
 *  Functions
 *
 * */

/**
 * Logs modified status depending on file path.
 *
 * @param {string} filePath
 * File path to consider.
 */
function logFileStatus(filePath) {
    const logLib = require('../libs/log');

    if (!filePath.includes('masters')) {
        logLib.warn('Modified', filePath);
    }
}

/* *
 *
 *  Tasks
 *
 * */

/**
 * Builds and watches the selected product.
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
    const { runCompiler } = require('../libs/typescript');

    if (processLib.isRunning('scripts-watch')) {
        logLib.warn('Running watch process detected.');
        if (!argv.force) {
            logLib.warn('Skipping task...');
            return;
        }
    }

    const productBuild = argv.product === 'Grid' || argv.product === 'Dashboards';
    const assembler = !productBuild && argv.assembler;
    const declarations = !productBuild && argv.dts;
    const codeDirectory = productBuild ? 'ts' : (
        assembler ? 'js' : 'code/es-modules'
    );
    const watchGlobs = productBuild ? [
        'ts/**/*.{ts,json}',
        // scripts-ts regenerates this file on each build.
        '!ts/Extensions/Debugger/ErrorMessages.ts',
        'css/**/*.css'
    ] : [`${codeDirectory}/**/*.js`, 'css/**/*.css'];

    const buildTasks = ['scripts-ts', 'scripts-css'];
    if (assembler) {
        buildTasks.push('scripts-js');
    }
    buildTasks.push('scripts-code');
    if (productBuild || (declarations && !assembler)) {
        buildTasks.push('scripts-webpack');
    }
    if (declarations) {
        buildTasks.push('jsdoc-dts');
    }

    const controller = new AbortController();
    const { signal } = controller;
    let watcher;

    processLib.isRunning('scripts-watch', true);
    processLib.onExit('scripts-watch-children', () => controller.abort());

    try {
        // Watch builds can overwrite only part of a previously cached bundle.
        forgetBuild(process.cwd(), productBuild ? argv.product : 'Highcharts');

        // Snapshot inputs before compilation. Core watches generated output.
        let cssHash = fsLib.getDirectoryHash('css', true);
        let codeHash = productBuild ? fsLib.getDirectoryHash(codeDirectory, true) : null;
        await gulpLib.run(...buildTasks);
        codeHash ??= fsLib.getDirectoryHash(codeDirectory, true);

        // Recheck once after discovery, through the same queue as later edits.
        let starting = true;
        watcher = gulp
            .watch(watchGlobs, {
                events: ['ready', 'add', 'change', 'unlink'],
                queue: true
            }, async () => {
                const force = argv.force && !starting;
                starting = false;
                const rebuildTasks = [];
                const newCodeHash = fsLib.getDirectoryHash(codeDirectory, true);
                const newCssHash = fsLib.getDirectoryHash('css', true);

                if (newCssHash !== cssHash || force) {
                    rebuildTasks.push('scripts-css');
                }
                if (newCodeHash !== codeHash || force) {
                    if (productBuild) {
                        rebuildTasks.push('scripts-ts', 'scripts-webpack');
                    } else if (assembler) {
                        rebuildTasks.push('scripts-js', 'scripts-code');
                    } else if (declarations) {
                        rebuildTasks.push('scripts-webpack');
                    }
                    if (declarations) {
                        rebuildTasks.push('jsdoc-dts');
                    }
                }

                // The compiler and webpack watchers handle normal Core edits.
                if (rebuildTasks.length === 0) {
                    if (newCodeHash === codeHash) {
                        logLib.success('No significant changes found.');
                    }
                    codeHash = newCodeHash;
                    return;
                }

                try {
                    await gulpLib.run(...rebuildTasks);
                    codeHash = newCodeHash;
                    cssHash = newCssHash;
                } catch (error) {
                    // A failed rebuild can leave partially updated outputs.
                    codeHash = void 0;
                    cssHash = void 0;
                    logLib.failure(error);
                }
            })
            .on('add', logFileStatus)
            .on('change', logFileStatus)
            .on('unlink', logFileStatus)
            .on('error', logLib.failure);

        logLib.warn('Watching [', watchGlobs.join(', '), '] ...');

        if (productBuild) {
            await new Promise((resolve, reject) => {
                watcher.once('close', resolve).once('error', reject);
            });
            return;
        }

        const args = ['-p', 'ts', '--watch', '--preserveWatchOutput'];
        if (assembler) {
            args.push('--outDir', 'js');
        }
        const compiler = runCompiler(args, assembler, { signal });
        if (assembler || declarations) {
            await compiler;
        } else {
            const webpack = processLib.execFile(process.execPath, [
                require.resolve('webpack/bin/webpack.js'),
                'watch',
                '-c',
                'tools/webpacks/highcharts.webpack.mjs'
            ], {
                signal,
                silent: 2
            });
            await Promise.race([compiler, webpack]);
        }
        throw new Error('A watch process exited unexpectedly.');
    } finally {
        controller.abort();
        await watcher?.close();
        processLib.isRunning('scripts-watch', false);
    }
}

require('./scripts-css.js');
require('./scripts-js.js');
require('./scripts-ts.js');

gulp.task('scripts-watch', task);
