/*
 * Copyright (C) Highsoft AS
 */

/* eslint func-style: 0, no-console: 0, max-len: 0 */
const gulp = require('gulp');
const { createHash, hash, randomUUID } = require('node:crypto');
const glob = require('glob');
const fs = require('fs');
const { formatLegacyProducts, getManifestVersion, validateProductVersion } = require('./dist-productsjs');
const {
    publishProductManifests,
    readManifestBase,
    readObjectWriteCondition,
    updateCurrentObject
} = require('./lib/publish-product-manifests');
const { getZipFileName } = require('./utils');
const log = require('../libs/log');
const { isDirectory, isDotEntry } = require('../libs/fs');
const {
    uploadFile,
    uploadFiles,
    getGitIgnoreMeProperties,
    getVersionPaths,
    getUploadRegion,
    startS3Session,
    writeDryRunObject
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

async function cloudflarePurgeCode(files) {
    const props = getGitIgnoreMeProperties();
    const Cloudflare = require('cloudflare');
    const cf = new Cloudflare({ apiToken: props['cloudflare.token'] });
    // The SDK retries rate-limited requests and rejects after the last attempt.
    // eslint-disable-next-line camelcase
    await cf.cache.purge({ zone_id: props['cloudflare.zone'], files });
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

function readReleaseZip(productName, version, manifest, expectedManifestVersion) {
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
        validateProductVersion(productName, entry);
        if (
            entry.nr !== expectedManifestVersion ||
            entry.zipSha512 !== digest ||
            entry.zipURL !== `https://code.highcharts.com/zips/${zipName}`
        ) {
            throw new Error(`products.json does not match ${zipName}. Run gulp dist-productsjs again.`);
        }
    }

    return { name: zipName, path: zipPath, content: zipContent, digest };
}

async function ensureVersionedZip(zip, key, session) {
    if (session.dryrun) {
        const path = await writeDryRunObject(key, zip.content, session, true);
        log.message(path, 'would be uploaded');
        return;
    }
    for (let attempt = 1; ; ++attempt) {
        try {
            await uploadFile(zip.path, key, session, void 0, { IfNoneMatch: '*' }, zip.content);
            return;
        } catch (error) {
            const status = error.$metadata?.httpStatusCode;
            if (status === 412) {
                break;
            }
            if (status !== 409 || attempt >= 5) {
                throw error;
            }
        }
    }

    // Older ZIPs can lack metadata and sidecars. Compare the stored archive.
    const { Body } = await session.region.getObject({ Bucket: session.bucket, Key: key });
    const digest = createHash('sha512');
    for await (const chunk of Body) {
        digest.update(chunk);
    }
    if (digest.digest('hex') !== zip.digest) {
        throw new Error(
            `Versioned ZIP ${key} already exists with different bytes. ` +
            'Retry with the original build artifacts or publish a new release version.'
        );
    }
}

async function publishLatestZip(zip, name, session, releaseId, recordWrite) {
    const key = `zips/${name}`;
    const sidecar = key + '.sha512';
    const cache = { CacheControl: 'no-cache' };
    const metadata = { sha512: zip.digest, releaseid: releaseId };
    await uploadFile(zip.path, key, session, void 0, { ...cache, Metadata: metadata }, zip.content);
    recordWrite(key);

    async function readLatestChecksum() {
        const { Metadata } = await session.region.headObject({ Bucket: session.bucket, Key: key });
        const digest = Metadata?.sha512;
        if (typeof digest !== 'string' || !/^[a-f0-9]{128}$/u.test(digest)) {
            throw new Error(`Missing or invalid SHA-512 metadata on ${key}`);
        }
        return `${digest}  ${name}\n`;
    }

    if (session.dryrun) {
        await uploadFile(zip.path + '.sha512', sidecar, session, void 0, cache, `${zip.digest}  ${name}\n`);
        recordWrite(sidecar);
        return;
    }

    // Keep verifying after the PUT because identical checksum bytes can restore an older ETag.
    await updateCurrentObject(sidecar, session, async () => {
        // Read the checksum ETag before the ZIP to fence out delayed writes.
        const condition = await readObjectWriteCondition(session, sidecar);
        return { content: await readLatestChecksum(), options: { ...cache, ...condition } };
    }, recordWrite, async content => content === await readLatestChecksum());
}

/**
 * Uploads JS and graphics for one product and records its updated mutable paths.
 *
 * @param {object} productProps containing name, prettyName, cdnPath and version
 * @param {object} options that includes s3 options that will be passed to the sdk.
 * @param {Function} recordWrite Records a successfully uploaded mutable key.
 * @return {Promise<void>} Resolves when the product's asset uploads succeed.
 */
async function uploadProductAssets(productProps, options, recordWrite) {
    const { distpath: localPath, name: prettyName, version, cdnpath } = productProps;
    const promises = [];
    const skipRoot = options.skipRoot;
    const fromDir = `${DIST_DIR}${localPath}`;
    const mutableKeys = new Set();
    const errors = [];

    function recordError(error) {
        errors.push(error);
    }

    function uploadAssets(files, s3Params) {
        promises.push(uploadFiles({
            ...options,
            files,
            name: prettyName,
            s3Params: { ...options.s3Params, ...s3Params },
            callback(from, to) {
                if (mutableKeys.has(to)) {
                    recordWrite(to);
                }
                log.message(`Uploaded ${from} --> ${to}`);
            },
            onError: recordError
        }).catch(recordError));
    }

    const gfxFromDir = `${fromDir}/gfx`;
    const gfxFiles = glob.sync(`${gfxFromDir}/**/*.*`, { posix: true })
        .filter(file => !isDirectory(file) && !isDotEntry(file));

    const gzippedFileDir = `${fromDir}/js-gzip`;
    const gzippedFiles = glob.sync(`${gzippedFileDir}/**/*`, { posix: true })
        .filter(file => !isDirectory(file) && !isDotEntry(file));

    if (cdnpath || cdnpath === '') {
        if (!skipRoot) {
            const rootJSFiles = gzippedFiles.map(file => toS3FilePath(file, localPath, cdnpath));
            rootJSFiles.forEach(file => mutableKeys.add(file.to));
            uploadAssets(rootJSFiles, {
                CacheControl: `public, max-age=${HTTP_MAX_AGE.oneDay}`,
                Expires: HTTP_EXPIRES.oneDay,
                ContentEncoding: 'gzip'
            });

            const rootGfxFiles = gfxFiles.map(file => toS3FilePath(file, localPath, cdnpath));
            rootGfxFiles.forEach(file => mutableKeys.add(file.to));
            uploadAssets(rootGfxFiles, {
                CacheControl: `public, max-age=${HTTP_MAX_AGE.oneDay}`,
                Expires: HTTP_EXPIRES.oneDay
            });
        }

        const versionJSFiles = [];
        const versionGfxFiles = [];
        for (const versionPath of getVersionPaths(version)) {
            const js = gzippedFiles.map(file => toS3FilePath(file, localPath, cdnpath, versionPath));
            const gfx = gfxFiles.map(file => toS3FilePath(file, localPath, cdnpath, versionPath));
            versionJSFiles.push(...js);
            versionGfxFiles.push(...gfx);
            if (versionPath !== version) {
                js.forEach(file => mutableKeys.add(file.to));
                gfx.forEach(file => mutableKeys.add(file.to));
            }
        }
        uploadAssets(versionJSFiles, {
            CacheControl: `public, max-age=${HTTP_MAX_AGE.fiveYears}`,
            Expires: HTTP_EXPIRES.fiveYears,
            ContentEncoding: 'gzip'
        });

        uploadAssets(versionGfxFiles, {
            CacheControl: `public, max-age=${HTTP_MAX_AGE.fiveYears}`,
            Expires: HTTP_EXPIRES.fiveYears
        });
    } else {
        log.warn('No cdnpath specified, skipping upload of js and gfx files.');
    }

    await Promise.all(promises);

    if (errors.length) {
        throw new globalThis.AggregateError(errors, `Failed to publish JS/gfx files for ${prettyName}: ${errors[0].message}`);
    }
}

async function publishRelease(packages, options, session, manifest, recordWrite) {
    if (!options.skipRoot) {
        await readManifestBase(session);
    }
    // Establish every versioned archive before changing mutable release URLs.
    for (const { zip } of packages) {
        const key = `zips/${zip.name}`;
        await ensureVersionedZip(zip, key, session);
        // Also invalidate a byte-identical ZIP to recover from a failed purge on retry.
        recordWrite(key);
        await uploadFile(zip.path + '.sha512', key + '.sha512', session, void 0, {}, `${zip.digest}  ${zip.name}\n`);
        recordWrite(key + '.sha512');
    }
    const results = await Promise.allSettled(packages.map(({ props }) => uploadProductAssets(props, options, recordWrite)));
    const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
    if (errors.length === 1) {
        throw errors[0];
    }
    if (errors.length > 1) {
        throw new globalThis.AggregateError(errors, errors.map(error => error.message).join('\n'));
    }

    if (!options.skipRoot) {
        for (const { props, zip } of packages) {
            const name = getZipFileName(props.name, 'latest');
            await publishLatestZip(zip, name, session, options.releaseId, recordWrite);
        }

        const updates = Object.fromEntries(packages.map(({ props }) => [props.name, manifest[props.name]]));
        if (session.dryrun) {
            const current = await readManifestBase(session);
            const products = { ...current?.products, ...updates };
            const files = [
                { to: 'products.js', content: Buffer.from(formatLegacyProducts(products)) },
                { to: 'products.json', content: Buffer.from(JSON.stringify(products, null, 4) + '\n') }
            ].map(file => ({ ...file, from: `${DIST_DIR}/${file.to}` }));
            await uploadFiles({ ...options, files, name: 'product manifests' });
        } else {
            await publishProductManifests(session, updates, options.releaseId, recordWrite);
        }
    }
}

/**
 * Upload code for all products (see example https://code.highcharts.com).
 *
 * @return {Promise<*> | Promise | Promise} Promise to keep
 */
async function distUploadCode() {
    const argv = require('yargs').argv;
    const [family, properties] = (() => {
        switch (argv.product) {
            case 'Grid':
                return ['Grid', require('./grid/build-properties.json')];
            case 'Dashboards':
                return ['Dashboards', require('./dashboards/build-properties.json')];
            default:
                return ['Highcharts', require('../../build-properties.json')];
        }
    })();
    const names = Object.keys(properties.products);
    const productNames = argv.products ? argv.products.split(',').map(value => {
        const selection = value.trim();
        const name = names.find(key => key === selection || properties.products[key].distpath === '/' + selection);
        if (!name) {
            throw new Error('Unknown release product: ' + selection);
        }
        return name;
    }) : names;

    let bucket = argv.bucket;
    if (argv.useGitIgnoreMe) {
        bucket = getGitIgnoreMeProperties()['amazon.s3.bucketname'].replace('s3://', '');
        log.message(`Using bucket ${bucket} as defined in git-ignore-me.properties.`);
    }

    if (!bucket && !argv.dryrun) {
        throw new Error('No --bucket or --use-git-ignore-me argument specified.');
    }

    const manifest = argv.skipRoot ? void 0 : JSON.parse(fs.readFileSync(`${DIST_DIR}/products.json`, 'utf8'));
    const expectedManifestVersion = getManifestVersion(family, properties.version);
    const packages = productNames.map(productName => {
        const props = { name: productName, ...properties.products[productName], version: properties.version };
        const gzippedFileDir = `${DIST_DIR}${props.distpath}/js-gzip`;
        if (!isDirectory(gzippedFileDir)) {
            throw new Error(`Missing folder ${gzippedFileDir}`);
        }
        return { props, zip: readReleaseZip(productName, props.version, manifest, expectedManifestVersion) };
    });
    const options = {
        bucket,
        dryrun: argv.dryrun,
        profile: argv.profile,
        skipRoot: argv.skipRoot,
        releaseId: argv.skipRoot ? void 0 : randomUUID(),
        onError: error => {
            throw error;
        }
    };
    const session = await startS3Session(bucket, argv.profile, getUploadRegion(bucket), argv.dryrun);
    const purgeKeys = new Set();
    let publicationError;
    try {
        await publishRelease(packages, options, session, manifest, key => purgeKeys.add(key));
    } catch (error) {
        publicationError = error;
    }

    // Finish S3 publication before attempting any purge, including after partial writes.
    const purgeErrors = [];
    if (argv.useGitIgnoreMe && !argv.dryrun) {
        const urls = Array.from(purgeKeys, key => `https://code.highcharts.com/${key}`);
        for (let i = 0; i < urls.length; i += 30) {
            const files = urls.slice(i, i + 30);
            try {
                await cloudflarePurgeCode(files);
            } catch (cause) {
                purgeErrors.push(new Error(`Could not purge ${files.join(', ')}`, { cause }));
            }
        }
    }
    if (purgeErrors.length) {
        const errors = publicationError ? [publicationError, ...purgeErrors] : purgeErrors;
        throw new globalThis.AggregateError(errors, errors.map(error => error.message).join('\n'));
    }
    if (publicationError) {
        throw publicationError;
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
