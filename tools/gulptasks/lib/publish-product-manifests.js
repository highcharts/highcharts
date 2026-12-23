/*
 * Copyright (C) Highsoft AS
 */

const fs = require('node:fs/promises');
const path = require('node:path');
const { formatLegacyProducts, validateProductVersion } = require('../dist-productsjs');
const { assertNoDryRunSymlinkAncestors, putS3Object } = require('./uploadS3');
const { getZipFileName } = require('../utils');

function parseProducts(content, bucket) {
    const products = JSON.parse(content);
    if (!products || typeof products !== 'object' || Array.isArray(products)) {
        throw new Error('Invalid products.json in ' + bucket);
    }
    for (const [name, entry] of Object.entries(products)) {
        validateProductVersion(name, entry);
    }
    return products;
}

async function readProducts(session) {
    const { Body, ETag } = await session.region.getObject({
        Bucket: session.bucket,
        Key: 'products.json'
    });
    return { products: parseProducts(await Body.transformToString(), session.bucket), ETag };
}

async function readObjectWriteCondition(session, key) {
    try {
        const { ETag } = await session.region.headObject({
            Bucket: session.bucket,
            Key: key
        });
        return { IfMatch: ETag };
    } catch (error) {
        if (error.name === 'NotFound' && error.$metadata?.httpStatusCode === 404) {
            return { IfNoneMatch: '*' };
        }
        throw error;
    }
}

async function readProductsIfPresent(session) {
    try {
        return await readProducts(session);
    } catch (error) {
        if (error.name === 'NoSuchKey' && error.$metadata?.httpStatusCode === 404) {
            return null;
        }
        throw error;
    }
}

async function readManifestBase(session) {
    if (session.dryrun) {
        const root = path.resolve('tmp', 's3');
        const bucket = path.resolve(root, session.bucket);
        assertNoDryRunSymlinkAncestors(root, path.resolve('tmp'));
        assertNoDryRunSymlinkAncestors(bucket, root);
        const json = path.join(bucket, 'products.json');
        const legacy = path.join(bucket, 'products.js');
        assertNoDryRunSymlinkAncestors(json, bucket);
        assertNoDryRunSymlinkAncestors(legacy, bucket);
        try {
            return { products: parseProducts(await fs.readFile(json, 'utf8'), session.bucket) };
        } catch (error) {
            if (error.code !== 'ENOENT') {
                throw error;
            }
        }
        try {
            await fs.access(legacy);
        } catch (error) {
            if (error.code === 'ENOENT') {
                return null;
            }
            throw error;
        }
    } else {
        const current = await readProductsIfPresent(session);
        if (current || (await readObjectWriteCondition(session, 'products.js')).IfNoneMatch === '*') {
            return current;
        }
        // A concurrent release may have created both objects since our first GET.
        const initialized = await readProductsIfPresent(session);
        if (initialized) {
            return initialized;
        }
    }
    throw new Error(
        `Bucket ${session.bucket} contains products.js but no products.json. ` +
        'Restore products.json or migrate the legacy manifest with verified release metadata before retrying.'
    );
}

async function updateCurrentObject(key, session, prepare, recordWrite, isCurrent) {
    for (let attempt = 1; attempt <= 5; ++attempt) {
        const update = await prepare();
        if (!update) {
            return false;
        }
        const { content, options } = update;
        if (!options.IfMatch && options.IfNoneMatch !== '*') {
            throw new Error('Missing S3 ETag for ' + key);
        }
        try {
            await putS3Object(key, content, options, session);
        } catch (error) {
            const status = error.$metadata?.httpStatusCode;
            if (attempt >= 5 || (status !== 412 && status !== 409)) {
                throw error;
            }
            continue;
        }
        recordWrite?.(key);
        if (!isCurrent || await isCurrent(content)) {
            return true;
        }
    }
    throw new Error(`Could not publish a current ${key} after 5 attempts`);
}

async function publishProductManifests(session, updates, releaseId, recordWrite) {
    const published = await updateCurrentObject('products.json', session, async () => {
        // Read the destination ETag before checking which aliases we still own.
        const current = await readManifestBase(session);
        const products = { ...current?.products };
        let ownsAlias = false;
        for (const [name, entry] of Object.entries(updates)) {
            const key = 'zips/' + getZipFileName(name, 'latest');
            const { Metadata } = await session.region.headObject({ Bucket: session.bucket, Key: key });
            if (!Metadata?.releaseid) {
                throw new Error('Missing release ID on ' + key);
            }
            if (Metadata.releaseid === releaseId) {
                // Even an identical retry must change the ETag to fence out a delayed writer.
                products[name] = { ...entry, zipReleaseId: releaseId };
                ownsAlias = true;
            }
        }
        if (!ownsAlias) {
            return null;
        }
        return {
            content: JSON.stringify(products, null, 4) + '\n',
            options: current ? { IfMatch: current.ETag } : { IfNoneMatch: '*' }
        };
    }, recordWrite);
    if (!published) {
        return;
    }

    async function readLegacyContent() {
        return formatLegacyProducts((await readProducts(session)).products);
    }
    // Repeated legacy content can regain its old ETag. Verify the projection
    // after the PUT as well, so a delayed writer repairs any stale overwrite.
    await updateCurrentObject('products.js', session, async () => {
        // Observe the destination before reading JSON. A newer projection will
        // then either be included in our read or cause our write to conflict.
        const options = await readObjectWriteCondition(session, 'products.js');
        return { content: await readLegacyContent(), options };
    }, recordWrite, async content => content === await readLegacyContent());
}

module.exports = { publishProductManifests, readManifestBase, readObjectWriteCondition, updateCurrentObject };
