/*
 * Copyright (C) Highsoft AS
 */

/* eslint func-style: 0, no-console: 0, max-len: 0 */
const gulp = require('gulp');
const { hash } = require('node:crypto');
const glob = require('glob');
const fs = require('fs');
const { getZipFileName } = require('./utils');
const log = require('../libs/log');
const { isDirectory, isDotEntry } = require('../libs/fs');
const {
    uploadFiles,
    getGitIgnoreMeProperties,
    getVersionPaths
} = require('./lib/uploadS3');


/**
 * Adds number of days to the given date.
 * @param {Date} date to add to
 * @param {integer} days to add to the date.
 * @return {Date} the new date with the added days.
 */
function addDays(date, days) {
    var result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
}

const DIST_DIR = 'build/dist';

const HTTP_MAX_AGE = {
    oneDay: 86400,
    month: 2592001,
    fiveYears: 157680000
};
const TODAY = new Date();
const HTTP_EXPIRES = {
    // approximate dates
    oneDay: addDays(TODAY, 1),
    month: addDays(TODAY, 30),
    fiveYears: addDays(TODAY, 365 * 5)
};

let purgeCacheRequests = 0;
let error429 = false;
async function cloudflarePurgeCode(files) {
    const argv = require('yargs').argv;

    if (!argv.useGitIgnoreMe || argv.dryrun) {
        return;
    }

    const props = getGitIgnoreMeProperties();
    const cf = require('cloudflare')({
        token: props['cloudflare.token']
    });

    purgeCacheRequests++;

    if (error429) {
        console.log(`Stopped purgeCache after ${purgeCacheRequests} requests`);
    } else {
        const resp = await cf.zones
            .purgeCache(props['cloudflare.zone'], { files })
            .catch(e => {
                if (e.statusCode === 429) {
                    error429 = true;
                }
                console.log(
                    'CloudFlare Error',
                    e.statusCode,
                    e.statusMessage,
                    purgeCacheRequests
                );
            });
        if (resp && resp.success) {
            console.log(`CloudFlare: purged ${files.length} files`);
        }
    }
}

/**
 * Transforms a filepath to a similar named S3 destination path. Specific for highcharts js upload.
 * @param {string} filePath to create a S3 destination path for.
 * @param {string} localPath where the file resides. E.g 'highstock'. Will be substituted with cdnPath.
 * @param {string} cdnPath where the files should be uploaded. E.g 'stock'.
 * @param {string} version for the distribution/release
 * @return {object} containing from and to parameters
 */
function toS3FilePath(filePath, localPath, cdnPath, version = false) {
    let toPath = filePath.replace(DIST_DIR, '').replace(localPath, cdnPath).replace('/', '');
    if (version) {
        toPath = toPath.replace('js-gzip/', `${version}/`).replace('gfx/', `${version}/gfx/`);
    } else {
        toPath = toPath.replace('js-gzip/', '');
    }
    return {
        from: filePath.trim(),
        to: toPath
    };
}

function readReleaseZip(productName, version, manifest) {
    const zipName = getZipFileName(productName, version);
    const zipPath = `${DIST_DIR}/${zipName}`;

    const checksumPath = zipPath + '.sha512';
    const checksum = fs.readFileSync(checksumPath, 'utf8');
    const zipContent = fs.readFileSync(zipPath);
    const digest = hash('sha512', zipContent);
    if (checksum !== `${digest}  ${zipName}\n`) {
        throw new Error(`Checksum mismatch for ${zipPath}. Run gulp dist-compress again.`);
    }
    if (manifest !== void 0) {
        const entry = manifest[productName];
        if (entry?.zipSha512 !== digest || entry.zipURL !== `https://code.highcharts.com/zips/${zipName}`) {
            throw new Error(`products.json does not match ${zipName}. Run gulp dist-productsjs again.`);
        }
    }

    return { name: zipName, path: zipPath, content: zipContent, digest };
}

/**
 * Uploads files for a specific highcharts product to S3.
 *
 * @param {object} productProps containing name, prettyName, cdnPath and version
 * @param {object} zip verified archive and digest
 * @param {object} options that includes s3 options that will be passed to the sdk.
 * @return {Promise<*> | Promise | Promise} Promise to keep
 */
function uploadProductPackage(productProps, zip, options) {
    const { distpath: localPath, name: prettyName, version, cdnpath } = productProps;
    const promises = [];
    const skipRoot = options.skipRoot;
    const fromDir = `${DIST_DIR}${localPath}`;
    const cdnFiles = [];

    const gfxFromDir = `${fromDir}/gfx`;
    const gfxFiles = glob.sync(`${gfxFromDir}/**/*.*`, { posix: true });
    const gfxFilesToRootDir = gfxFiles.map(file => toS3FilePath(file, localPath, cdnpath));

    const gzippedFileDir = `${fromDir}/js-gzip`;
    if (!fs.existsSync(gzippedFileDir)) {
        throw new Error(`Missing folder ${gzippedFileDir}`);
    }

    const gzippedFiles = glob.sync(`${gzippedFileDir}/**/*`, { posix: true });
    const gzippedFilesToRootDir = gzippedFiles.map(file => toS3FilePath(file, localPath, cdnpath));

    const versionPaths = getVersionPaths(version);
    let gzippedFilesToVersionDir = [];
    let gfxFilesToVersionedDir = [];

    versionPaths.forEach(versionPath => {
        gzippedFilesToVersionDir = [...gzippedFilesToVersionDir, ...gzippedFiles.map(file => toS3FilePath(file, localPath, cdnpath, versionPath))];
        gfxFilesToVersionedDir = [...gfxFilesToVersionedDir, ...gfxFiles.map(file => toS3FilePath(file, localPath, cdnpath, versionPath))];
    });

    const zipNames = skipRoot ? [zip.name] : [zip.name, getZipFileName(prettyName, 'latest')];
    for (const name of zipNames) {
        const files = [
            { from: zip.path, to: `zips/${name}`, content: zip.content },
            {
                from: zip.path + '.sha512',
                to: `zips/${name}.sha512`,
                content: `${zip.digest}  ${name}\n`
            }
        ];
        const upload = uploadFiles({
            bucket: options.bucket,
            dryrun: options.dryrun,
            files,
            name: prettyName,
            s3Params: name === zip.name ? {} : { CacheControl: 'no-cache' },
            onError: error => {
                throw error;
            }
        });
        promises.push(upload.then(() => cloudflarePurgeCode(
            files.map(file => `https://code.highcharts.com/${file.to}`)
        )));
    }

    if (cdnpath || cdnpath === '') {
        if (!skipRoot) {
            const rootJSFiles = gzippedFilesToRootDir.filter(
                path => !isDirectory(path.from) && !isDotEntry(path.from)
            );
            cdnFiles.push.apply(cdnFiles, rootJSFiles);
            promises.push(uploadFiles({
                bucket: options.bucket,
                dryrun: options.dryrun,
                files: rootJSFiles,
                name: prettyName,
                s3Params: {
                    ...options.s3Params,
                    CacheControl: `public, max-age=${HTTP_MAX_AGE.oneDay}`,
                    Expires: HTTP_EXPIRES.oneDay,
                    ContentEncoding: 'gzip'
                }
            }));

            const rootGfxFiles = gfxFilesToRootDir.filter(
                path => !isDirectory(path.from) && !isDotEntry(path.from)
            );
            cdnFiles.push.apply(cdnFiles, rootGfxFiles);
            promises.push(uploadFiles({
                bucket: options.bucket,
                dryrun: options.dryrun,
                files: rootGfxFiles,
                name: prettyName,
                s3Params: {
                    ...options.s3Params,
                    CacheControl: `public, max-age=${HTTP_MAX_AGE.oneDay}`,
                    Expires: HTTP_EXPIRES.oneDay
                }
            }));
        }

        const versionJSFiles = gzippedFilesToVersionDir.filter(
            path => !isDirectory(path.from) && !isDotEntry(path.from)
        );
        cdnFiles.push.apply(cdnFiles, versionJSFiles);
        promises.push(uploadFiles({
            bucket: options.bucket,
            dryrun: options.dryrun,
            files: versionJSFiles,
            name: prettyName,
            s3Params: {
                ...options.s3Params,
                CacheControl: `public, max-age=${HTTP_MAX_AGE.fiveYears}`,
                Expires: HTTP_EXPIRES.fiveYears,
                ContentEncoding: 'gzip'
            }
        }));

        const versionGfxFiles = gfxFilesToVersionedDir.filter(
            path => !isDirectory(path.from) && !isDotEntry(path.from)
        );
        cdnFiles.push.apply(cdnFiles, versionGfxFiles);
        promises.push(uploadFiles({
            bucket: options.bucket,
            dryrun: options.dryrun,
            files: versionGfxFiles,
            name: prettyName,
            s3Params: {
                ...options.s3Params,
                CacheControl: `public, max-age=${HTTP_MAX_AGE.fiveYears}`,
                Expires: HTTP_EXPIRES.fiveYears
            }
        }));
    } else {
        log.warn('No cdnpath specified, skipping upload of js and gfx files.');
    }

    // Purge CloudFlare cache POC. Currently stopped by rate limiting?
    const cloudflarePaths = cdnFiles.reduce((paths, f) => {
        if (
            // f.to.indexOf('es-modules') === -1 &&
            // f.to.indexOf('.js.map') === -1 &&
            !/\/[0-9]+\.[0-9]+\.[0-9]+\//u.test(f.to)
        ) {
            paths.push(`https://code.highcharts.com/${f.to}`);
        }
        return paths;
    }, []);

    // fs.writeFileSync('files-to-purge.txt', cloudflarePaths.join('\n'));

    while (cloudflarePaths.length) {
        promises.push(cloudflarePurgeCode(cloudflarePaths.splice(0, 30)));
    }

    return Promise.all(promises);
}

/**
 * Upload code for all products (see example https://code.highcharts.com).
 *
 * @return {Promise<*> | Promise | Promise} Promise to keep
 */
async function distUploadCode() {
    const argv = require('yargs').argv;
    const properties = (() => {
        switch (argv.product) {
            case 'Grid':
                return require('./grid/build-properties.json');
            case 'Dashboards':
                return require('./dashboards/build-properties.json');
            default:
                return require('../../build-properties.json');
        }
    })();
    const products = ((argv.products && argv.products.split(',')) || properties.products); // one or more of 'highcharts', 'highstock', 'highmaps', 'gantt', ...

    console.log(products);

    let bucket = argv.bucket;
    if (argv.useGitIgnoreMe) {
        bucket = getGitIgnoreMeProperties()['amazon.s3.bucketname'].replace('s3://', '');
        log.message(`Using bucket ${bucket} as defined in git-ignore-me.properties.`);
    }

    if (!bucket && !argv.dryrun) {
        throw new Error('No --bucket or --use-git-ignore-me argument specified.');
    }

    const manifestContent = argv.skipRoot ? void 0 : fs.readFileSync(`${DIST_DIR}/products.json`);
    const manifest = argv.skipRoot ? void 0 : JSON.parse(manifestContent.toString('utf8'));
    const packages = Object.keys(products).map(productName => {
        if (!properties.products[productName]) {
            throw new Error(`Could not find entry in build-properties.json for: ${productName}`);
        }
        const props = { name: productName, ...products[productName], version: properties.version };
        return { props, zip: readReleaseZip(productName, props.version, manifest) };
    });
    const options = { bucket, dryrun: argv.dryrun, skipRoot: argv.skipRoot };
    await Promise.all(packages.map(({ props, zip }) => uploadProductPackage(props, zip, options)));

    if (!argv.skipRoot) {
        const files = [
            { from: `${DIST_DIR}/products.js`, to: 'products.js' },
            { from: `${DIST_DIR}/products.json`, to: 'products.json', content: manifestContent }
        ];
        await uploadFiles({
            dryrun: argv.dryrun,
            files,
            name: 'product manifests',
            bucket,
            profile: argv.profile,
            onError: error => {
                throw error;
            }
        });
        await cloudflarePurgeCode(files.map(file => `https://code.highcharts.com/${file.to}`));
    }
}

distUploadCode.description = 'Uploads distribution files (zipped/binary) to code bucket.';
distUploadCode.flags = {
    '--bucket': 'S3 bucket to upload to. Is overridden if --use-git-ignore-me is defined.',
    '--dryrun': 'Writes the resulting file tree to ./tmp/s3/ instead of uploading. (optional)',
    '--product': 'Product to upload. E.g. Highcharts, Grid. (optional - default is Highcharts)',
    '--products': 'Comma-separated list of products to upload, according to the selected product. For ' +
        'product=Highcharts, e.g highcharts,highmaps (optional - default is all products defined in proper build-properties.json).',
    '--profile': 'AWS profile to load from AWS credentials file. If no profile is provided the default profile or ' +
        'standard AWS environment variables for credentials will be used. (optional)',
    '--skip-root': 'Skip uploads to the CDN root and only upload versioned paths. Useful for hotfixes on older majors. (optional)',
    '--use-git-ignore-me': 'Will look for bucket in git-ignore-me.properties file (fallback as previously used by ant build). Required if ---bucket not specified.'
};

gulp.task('dist-upload-code', distUploadCode);
