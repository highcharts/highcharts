/*
 * Copyright (C) Highsoft AS
 */

/* eslint-disable node/no-unsupported-features/es-syntax */

const gulp = require('gulp');
const path = require('path');

/* *
 *
 *  Constants
 *
 * */

const BASE = path.join(__dirname, '..', '..');

const CODE_DIRECTORY = path.join(BASE, 'code');

const CONFIGURATION_FILE = path.join(
    BASE, 'node_modules', '_gulptasks_test.json'
);

const TS_DIRECTORY = path.join(BASE, 'ts');

const TESTS_DIRECTORY = path.join(BASE, 'samples', 'unit-tests');

/* *
 *
 *  Functions
 *
 * */

/**
 * Reject legacy runner flags that Playwright does not receive.
 *
 * @param {Object} argv Command-line arguments.
 * @return {void}
 */
function rejectRetiredFlags(argv) {
    const retiredVisualFlag = ['reference', 'visualcompare']
        .find(flag => flag in argv);

    if (retiredVisualFlag) {
        throw new Error(
            `--${retiredVisualFlag} is no longer supported by gulp test. ` +
            'Use `npm run test:pw:visual` for visual tests. ' +
            'Set VISUAL_TEST_REFERENCE=1 when generating references.'
        );
    }

    const retiredFlag = [
        'browsers', 'browsercount', 'splitbrowsers', 'debug',
        'testsAbsolutePath', 'ts', 'dots', 'timeout'
    ].find(flag => flag in argv);

    if (argv.tests) {
        throw new Error(`
            --tests is no longer supported by gulp test.
            Instead, try running playwright with an environment variable:
            QUNIT_TEST_PATH=${argv.tests} npx playwright test --project=qunit
        `);
    } else if (retiredFlag) {
        throw new Error(
            `--${retiredFlag} is no longer supported by gulp test. ` +
            'Use `npx playwright test` for browser selection, test filtering ' +
            'and other Playwright options.'
        );
    }
}

/**
 * Check that each demo.details has the correct js_wrap setting required for it
 * it to display correctly on jsFiddle.
 *
 * @return {void}
 */
function checkJSWrap() {

    const fs = require('fs');
    const glob = require('glob');
    const LogLib = require('../libs/log');
    const yaml = require('js-yaml');

    let errors = 0;

    glob.sync(
        process.cwd() + '/samples/+(highcharts|stock|maps|gantt)/**/demo.html'
    ).forEach(f => {

        const detailsFile = f.replace(/\.html$/u, '.details');

        try {
            const details = yaml.safeLoad(
                fs.readFileSync(detailsFile, 'utf-8')
            );
            if (details.js_wrap !== 'b') {
                LogLib.failure('js_wrap not found:', detailsFile);
                errors++;
            }
        } catch {
            LogLib.failure('File not found:', detailsFile);
            errors++;
        }
    });

    if (errors) {
        throw new Error('Missing js_wrap setting');
    }
}

function checkSamplesConsistency() {
    const FSLib = require('../libs/fs.js');
    const { existsSync } = require('node:fs');
    const glob = require('glob');
    const LogLib = require('../libs/log');

    let errors = 0;

    // Avoid double-commit of demo.js and demo.ts
    glob.sync(
        FSLib.path(process.cwd() + '/samples/*/demo/*', true)
    ).forEach(p => {
        if (existsSync(FSLib.path(p + '/demo.ts'))) {
            const gitignore = FSLib.path(p + '/.gitignore');
            if (!existsSync(gitignore)) {
                LogLib.failure(
                    'Should have a .gitignore file when demo.ts exists',
                    p
                );
                errors++;
            } else {
                const content = FSLib.getFile(gitignore);
                if (!content.includes('demo.js')) {
                    LogLib.failure(
                        'Should list demo.js in .gitignore file when demo.ts exists',
                        p
                    );
                    errors++;
                }
            }
        }
    });

    if (errors) {
        throw new Error('Samples validation failed');
    }
}

/**
 * Checks if demos (public ones for the website) have valid configuration
 * @return {void}
 */
function checkDemosConsistency() {
    const fs = require('fs');
    const pages = require('../../samples/demo-config');

    // Get categories and tags from the demo config
    const tags = [],
        categories = [];

    Object.keys(pages).forEach(key => {
        const page = pages[key];
        if (page.filter && page.filter.tags) {
            tags.push(...page.filter.tags);
        }
        if (page.categories) {
            categories.push(...page.categories);
        }
    });

    const glob = require('glob');
    const FSLib = require('../libs/fs.js');
    const LogLib = require('../libs/log');
    const yaml = require('js-yaml');
    const assert = require('node:assert');
    const { existsSync } = require('node:fs');

    let errors = 0;


    glob.sync(
        FSLib.path(process.cwd() + '/samples/*/demo/*', true)
    ).forEach(p => {
        if (existsSync(FSLib.path(p + '/demo.html'))) {
            assert(
                existsSync(FSLib.path(p + '/demo.details')),
                `Missing demo.details file at ${p}`
            );
        }
    });

    glob.sync(
        FSLib.path(process.cwd() + '/samples/*/*/*/demo.details', true)
    ).forEach(detailsFile => {
        detailsFile = FSLib.path(detailsFile, true);

        if (/\/samples\/(\w+)\/demo\//u.test(detailsFile)) {
            try {
                const details = yaml.safeLoad(
                    fs.readFileSync(detailsFile, 'utf-8')
                );

                if (typeof details !== 'object') {
                    throw new Error('Malformed details file');
                }

                const { name, categories: demoCategories, tags: demoTags } = details;
                if (!name || /High.*demo/u.test(name)) {
                    LogLib.failure('no name set, or default name used:', detailsFile);
                    errors++;
                }

                if (!demoCategories || !demoCategories.length) {
                    LogLib.failure('no categories found:', detailsFile);
                    errors++;
                } else {
                    if (!demoCategories.every(category => categories.includes(typeof category === 'object' ? Object.keys(category)[0] : category))) {
                        LogLib.failure('one or more categories are missing from demo-config:', detailsFile);
                        errors++;
                    }
                }

                if (!demoTags || !demoTags.length) {
                    LogLib.failure('no tags found:', detailsFile);
                    errors++;
                } else {
                    if (!demoTags.some(tag => tag === 'unlisted' || tags.includes(tag))) {
                        LogLib.failure('demo.details should include at least one tag from demo-config.js ', detailsFile);
                        errors++;
                    }
                }

            } catch {
                LogLib.failure('File not found:', detailsFile);
                errors++;
            }

        }
    });

    if (errors) {
        throw new Error('Demo validation failed');
    }
}

/**
 * Checks if documentation is added to sidebar file
 * @async
 * @return {Promise<void>}
 */
function checkDocsConsistency() {
    const FS = require('fs');
    const LogLib = require('../libs/log');

    const sidebar = require('../../docs/sidebars.js');
    const { unlisted } = require('../../docs/doc-config.js');
    const sidebarDocs = [];

    // Recursive function to collect doc paths from sidebar
    function collectDocs(item) {
        if (Array.isArray(item)) {
            item.forEach(collectDocs);
        } else if (typeof item === 'string') {
            sidebarDocs.push(item);
        } else if (typeof item === 'object') {
            Object.values(item).forEach(collectDocs);
        }
    }

    // Start collecting docs from sidebar.docs
    collectDocs(sidebar.docs);

    const dirs = FS.readdirSync('docs/');
    const foundDocs = [];

    try {
        dirs.forEach(dir => {
            if (FS.statSync('docs/' + dir).isDirectory()) {
                FS.readdirSync(path.join('docs/', dir))
                    .filter(file => FS.statSync(path.join('docs/', dir, file)).isFile() && path.extname(file) === '.md')
                    .forEach(file => {
                        foundDocs.push(dir + '/' + file.replace('.md', ''));
                    });
            }
        });
    } catch (error) {
        throw new Error(error);
    }

    const docsNotAdded = foundDocs.filter(file => {
        if (unlisted.includes(file)) {
            return false;
        }
        return !sidebarDocs.includes(file);
    });

    if (docsNotAdded.length > 0) {
        LogLib.failure(`❌  Found ${docsNotAdded.length} docs not added to '/docs/sidebars.js' or '/docs/doc-config.js':`);
        docsNotAdded.forEach(file => LogLib.warn(`   '${file}'`));
        throw new Error('Docs not added to sidebar');
    }

    // Check links and references to samples

}

/* *
 *
 *  Tasks
 *
 * */

/**
 * Run the test suite.
 *
 * @param {Function} gulpback
 * Internal async function by Gulp.js.
 *
 * @return {Promise<void>}
 *         Promise to keep
 */
async function test(gulpback) {
    const argv = require('yargs').argv;
    const logLib = require('../libs/log');
    const PluginError = require('plugin-error');

    const { shouldRun, saveRun, HELP_TEXT_COMMON } = require('./lib/test');

    rejectRetiredFlags(argv);

    if (argv.help || argv.helpme) {
        logLib.message(
            `HIGHCHARTS PLAYWRIGHT TEST RUNNER

Available arguments for 'gulp test':` +
            HELP_TEXT_COMMON
        );
        return;
    }

    checkDocsConsistency();
    checkSamplesConsistency();
    checkDemosConsistency();
    checkJSWrap();

    const forceRun = !!argv.force;

    // Extract --project parameter from command line arguments
    // This is passed directly to Playwright, not parsed by yargs
    // Supports both --project value and --project=value formats
    let projectParam = null;
    for (let i = 0; i < process.argv.length; i++) {
        const arg = process.argv[i];
        if (arg === '--project' && i + 1 < process.argv.length) {
            projectParam = process.argv[i + 1];
            break;
        } else if (arg.startsWith('--project=')) {
            projectParam = arg.split('=')[1];
            break;
        }
    }

    // Use different config file for different projects to avoid cache conflicts
    const configFile = projectParam ?
        CONFIGURATION_FILE.replace('.json', `_${projectParam}.json`) :
        CONFIGURATION_FILE;

    const runConfig = {
        configFile,
        codeDirectory: CODE_DIRECTORY,
        tsDirectory: TS_DIRECTORY,
        testsDirectory: TESTS_DIRECTORY,
        project: projectParam
    };

    const { getProductTests, getProducts } = require('./lib/test');
    const productTests = getProductTests();

    // If false, there are no modified products. If undefined, run all tests.
    if (productTests === false) {
        logLib.message('No tests to run, exiting early');
        return;
    }

    const shouldRunTests = forceRun ||
        (await shouldRun(runConfig).catch(error => {
            logLib.failure(error.message);

            logLib.failure(
                '✖ The files have not been built' +
                ' since the last source code changes.' +
                ' Run `npx gulp` and try again.' +
                ' If this error occures contantly ' +
                ' without a reason, then remove ' +
                '`node_modules/_gulptasks_*.json` files.'
            );

            return false;
        }));

    if (shouldRunTests) {

        logLib.message('Run `gulp test --help` for available options');

        // Unit tests use Playwright
        const processLib = require('../libs/process');

        // Conditionally build required code
        await gulp.task('scripts')(gulpback);

        // Determine which Playwright projects to run
        const products = argv.modified ? getProducts() : (argv.product ? [argv.product] : null);
        const prods = products?.length ? products : ['Core'];
        const hasGrid = prods.includes('Grid');

        const hasDashboards = prods.includes('Dashboards');
        const hasHC = prods.some(p => ['Core', 'Stock', 'Maps', 'Gantt', 'Accessibility'].includes(p));

        const gridLiteProj = ['grid-lite', 'grid-shared'];
        const gridProProj = ['grid-pro'];
        const dashProj = ['setup-dashboards', 'dashboards'];
        const hcProj = ['setup-highcharts', 'highcharts', 'qunit'];
        const a11yProj = ['setup-highcharts', 'qunit'];

        const commands = [];
        if (hasGrid) {
            commands.push({ projects: gridLiteProj, grep: '' });
            commands.push({ projects: gridProProj, grep: '' });
        }
        if (hasDashboards) {
            commands.push({ projects: dashProj, grep: '' });
        }
        if (hasHC) {
            const hcGrep = Array.isArray(productTests) && productTests.length > 0 ?
                `--grep "unit-tests/(${productTests.join('|')})"` :
                '';
            commands.push({ projects: hcProj, grep: hcGrep });
        }
        if ((hasGrid || hasDashboards) && !hasHC) {
            commands.push({ projects: a11yProj, grep: '--grep "unit-tests/(accessibility)"' });
        }
        if (commands.length === 0) {
            commands.push({ projects: hcProj, grep: '' });
        }

        for (const { projects, grep } of commands) {
            const cmd = `npx playwright test ${projects.map(p => `--project=${p}`).join(' ')} ${grep}`.trim();
            logLib.message(`Running: ${cmd}`);
            try {
                await processLib.exec(cmd);
            } catch {
                if (argv.speak) {
                    logLib.say('Tests failed!');
                }
                throw new PluginError('playwright', { message: 'Tests failed' });
            }
        }

        if (argv.speak) {
            logLib.say('Tests succeeded!');
        }

        saveRun(runConfig);
    }
}

gulp.task('test', gulp.series('test-docs', test));
