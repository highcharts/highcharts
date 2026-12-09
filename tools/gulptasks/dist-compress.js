/*
 * Copyright (C) Highsoft AS
 */

const gulp = require('gulp');
const { hash } = require('node:crypto');
const fs = require('fs');
const libFS = require('../libs/fs');
const zlib = require('zlib');
const glob = require('glob');
const path = require('path');
const log = require('../libs/log');
const yargs = require('yargs');
const zip = require('gulp-zip');
const { pipeline } = require('node:stream/promises');
const { getZipFileName } = require('./utils');


const DIST_DIR = 'build/dist';

function getProperties() {
    const argv = require('yargs').argv;
    const distProduct = argv.product || 'Highcharts';

    switch (distProduct) {
        case 'Grid':
            return require('./grid/build-properties.json');
        case 'Dashboards':
            return require('./dashboards/build-properties.json');
        default:
            return require('../../build-properties.json');
    }
}


/**
 * Creates release ZIPs and their SHA-512 checksum files.
 *
 * @return {Promise<*> | Promise | Promise} Promise to keep
 */
function distZip() {
    const { products, version } = getProperties();
    // ZIP DOS timestamps store local calendar fields.
    const modifiedTime = new Date(1980, 0, 1);

    const zipTasks = Object.keys(products).map(key => {
        const product = products[key];
        const name = key;

        const { distpath } = product;

        const dirToZip = `${DIST_DIR}${distpath}`;
        if (!fs.existsSync(dirToZip)) {
            return Promise.reject(new Error(`Missing folder: ${dirToZip}. Has the other dist tasks been run in advance?`));
        }

        const zipFileName = getZipFileName(name, version);
        const excludedDir = `!${dirToZip}/js-gzip/**`;
        log.message(`Zipping file: ${DIST_DIR}/${zipFileName}, excluding sub-directory ${excludedDir}`);

        return pipeline(
            gulp.src([dirToZip + '/**', excludedDir], { encoding: false }),
            zip(zipFileName, { modifiedTime }),
            gulp.dest(DIST_DIR),
            async files => {
                for await (const file of files) {
                    const digest = hash('sha512', file.contents);
                    await fs.promises.writeFile(
                        file.path + '.sha512',
                        `${digest}  ${zipFileName}\n`
                    );
                }
            }
        );
    });

    return Promise.all(zipTasks);
}

/**
 * Creates gzipped version of files in build/dist/{productname}/code and stores them
 * in build/dist/{productname}/js-gzip. E.g. build/dist/highcharts/code --> gzip and store in build/dist/highcharts/code/js-gzip
 *
 * @return {Promise<*> | Promise | Promise} Promise to keep
 */
function distGZip() {
    const { products } = getProperties();

    Object
        .keys(products)
        .forEach(key => {
            const { distpath } = products[key];
            const jsGzipDir = path.join(
                DIST_DIR,
                distpath.replace(/^\//u, ''),
                'js-gzip'
            );

            if (libFS.isDirectory(jsGzipDir)) {
                log.message('Deleting dir ', jsGzipDir);
                libFS.deleteDirectory(jsGzipDir);
            }
        });

    log.starting('GZipping files..');

    let streams = [];
    Object.keys(products).forEach(key => {
        const dirToZip = `${DIST_DIR}${products[key].distpath}/code`;
        const files = glob.sync(`${dirToZip}/**/*+(.js|.json|.css|.map)`, { posix: true });

        log.message(`Gzipping files for ${key}... `);
        streams = files.map(filename => {
            if (yargs.argv.verbose) {
                log.message('Processing file: ', filename);
            }
            const fileContents = fs.createReadStream(filename);
            const destination = `${filename.replace('/code/', '/js-gzip/')}`;
            fs.mkdirSync(destination.substring(0, destination.lastIndexOf('/') + 1), { recursive: true });

            const gzip = zlib.createGzip();
            const writeStream = fs.createWriteStream(destination);
            return pipeline(
                fileContents,
                gzip,
                writeStream
            );
        });
    });

    return Promise.all(streams);


}


gulp.task('dist-compress', gulp.series(distZip, distGZip));
