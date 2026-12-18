/*
 * Copyright (C) Highsoft AS
 */

const gulp = require('gulp');
const path = require('path');

/* *
 *
 *  Constants
 *
 * */

const TEST_FOLDER = path.join('test', 'typescript-dts');
const FOLDER_NAMES_WHITELIST = [
    'classes',
    'dashboards',
    'es-modules',
    'grid',
    'highcharts',
    'highcharts-3d',
    'highcharts-gantt',
    'highcharts-more',
    'highmaps',
    'highstock',
    'indicators',
    'modules',
    'samples',
    'themes'
];

function isAllowedTestFolder(folder) {
    const name = path.basename(folder);
    return FOLDER_NAMES_WHITELIST.includes(name) &&
        path.resolve(folder) === path.resolve(TEST_FOLDER, name);
}

/* *
 *
 *  Tasks
 *
 * */

/**
 * Test TypeScript declarations in the code folder using tsconfig.json.
 *
 * @param  {object} argv
 *         Command line arguments
 *
 * @return {Promise<void>}
 *         Promise to keep
 */
async function lintDTS(argv) {
    const fsLib = require('../libs/fs');
    const logLib = require('../libs/log');
    const { runCompiler } = require('../libs/typescript');
    const product = argv.product || 'Highcharts';

    logLib.message(`Linting TypeScript declarations (.d.ts) for ${product} ...`);

    let directories = fsLib.getDirectoryPaths(TEST_FOLDER, false);

    // Check if all directories are in the whitelist
    const disallowedDirectories = directories.filter(
        folder => !isAllowedTestFolder(folder)
    );

    if (disallowedDirectories.length > 0) {
        logLib.failure(
            'Some directories are not in the whitelist:',
            disallowedDirectories.join(', ')
        );
        throw new Error(
            'Some directories are not in the whitelist: ' +
            disallowedDirectories.join(', ')
        );
    }

    if (product === 'Highcharts') {
        directories = directories.filter(folder => !(
            folder.includes('dashboards') ||
            folder.includes('grid')
        ));
    } else if (product === 'Grid') {
        directories = [path.join(TEST_FOLDER, 'grid')];
    } else if (product === 'Dashboards') {
        directories = [path.join(TEST_FOLDER, 'dashboards')];
    }

    try {
        for (const folder of directories) {
            await runCompiler(['-p', folder]);
            if (argv.compatibility) {
                await runCompiler(['-p', folder], true);
            }
        }
        logLib.success('Finished linting');
    } catch (error) {
        if (product === 'Dashboards') {
            logLib.failure('Build the Highcharts declarations first using "npx gulp jsdoc-dts".');
        }
        throw error;
    }
}

lintDTS.description = 'Test TypeScript declarations in the code folder using tsconfig.json';
lintDTS.flags = {
    '--compatibility': 'Also check the same declarations with TypeScript 6',
    '--product': 'Test project TypeScript declarations only: Highcharts (default), Grid, Dashboards'
};
gulp.task('lint-dts', () => lintDTS(require('yargs').argv));

module.exports = {
    lintDTS,
    isAllowedTestFolder,
    FOLDER_NAMES_WHITELIST,
    TEST_FOLDER
};
