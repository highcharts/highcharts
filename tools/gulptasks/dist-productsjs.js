/*
 * Copyright (C) Highsoft AS
 */

const gulp = require('gulp');
const fs = require('node:fs');
const Path = require('path');
const { getZipFileName } = require('./utils');

/* *
 *
 *  Constants
 *
 * */

const TARGET_FILE = Path.join('build', 'dist', 'products.js');
const JS_PREFIX = 'var products = ';

const PRODUCT_NAMES = {
    Highcharts: [
        'Highcharts',
        'Highcharts Stock',
        'Highcharts Maps',
        'Highcharts Gantt'
    ],
    Dashboards: ['Highcharts Dashboards'],
    Grid: [
        'Highcharts Grid Lite',
        'Highcharts Grid Pro'
    ]
};

/* *
 *
 *  Tasks
 *
 * */

function getManifestVersion(family, version) {
    return family === 'Highcharts' ? version.split('-')[0] : version;
}

function validateProductVersion(name, entry) {
    if (typeof entry?.date !== 'string' || typeof entry.nr !== 'string' || !entry.nr.trim()) {
        throw new Error(`Invalid date or version for ${name} in products.json`);
    }
}

function formatLegacyProducts(products) {
    const entries = Object.entries(products).map(([name, { date, nr }]) => [name, { date, nr }]);
    return JS_PREFIX + JSON.stringify(Object.fromEntries(entries), null, 4) + '\n';
}

async function writeProducts(products) {
    await fs.promises.writeFile(
        TARGET_FILE,
        formatLegacyProducts(products)
    );

    await fs.promises.writeFile(
        TARGET_FILE.replace('products.js', 'products.json'),
        JSON.stringify(products, void 0, '    ') + '\n'
    );
}

/**
 * Writes local versions and ZIP metadata for the product family being built.
 *
 * @param  {object} options
 *         Options in case of dashboards.
 *
 * @return {Promise<void>}
 *         Promise to keep
 */
async function distProductsJS(options) {
    const LogLib = require('../libs/log');
    const argv = require('yargs').argv;
    const distProduct = argv.product || (
        options.dashboards ? 'Dashboards' : 'Highcharts'
    );
    const release = options.release || argv.release;

    LogLib.message(`Creating ${TARGET_FILE} for ${distProduct} ...`);
    const products = {};

    let date, version;

    if (distProduct === 'Highcharts') {
        const buildProperties = require('../../build-properties.json');
        const packageJson = require('../../package.json');
        date = buildProperties.date || '';
        version = buildProperties.version || packageJson.version;
    } else if (distProduct === 'Grid') {
        const buildProperties = require('./grid/build-properties.json');

        date = new Date().toISOString().split('T')[0];
        version = buildProperties.version;
    } else if (distProduct === 'Dashboards') {
        const buildProperties = require('./dashboards/build-properties.json');

        date = new Date().toISOString().split('T')[0];
        version = buildProperties.version;
    } else {
        if (!release) {
            throw new Error('No `--release x.x.x` provided.');
        }

        date = new Date().toISOString().split('T')[0];
        version = release;
    }

    const nr = getManifestVersion(distProduct, version);
    for (const name of PRODUCT_NAMES[distProduct]) {
        const zipName = getZipFileName(name, version);
        const zipURL = `https://code.highcharts.com/zips/${zipName}`;
        const product = { date, nr, zipURL };
        if (!argv.skipDistCompress) {
            const sidecar = Path.join(Path.dirname(TARGET_FILE), zipName + '.sha512');
            let checksum;
            try {
                checksum = fs.readFileSync(sidecar, 'utf8');
            } catch (error) {
                if (error.code === 'ENOENT') {
                    throw new Error(
                        `Missing ZIP checksum ${sidecar}. Run gulp dist-compress --product ${distProduct} first.`,
                        { cause: error }
                    );
                }
                throw error;
            }
            const match = /^([a-f0-9]{128}) {2}(.+)\n$/u.exec(checksum);
            if (!match || match[2] !== zipName) {
                throw new Error(`Invalid ZIP checksum in ${sidecar}`);
            }
            product.zipSha512 = match[1];
        }
        products[name] = product;
    }

    await writeProducts(products);

    LogLib.success('Created', TARGET_FILE);
}


gulp.task('dist-productsjs', distProductsJS);

module.exports = {
    formatLegacyProducts,
    getManifestVersion,
    validateProductVersion,
    writeProducts,
    distProductsJS
};
