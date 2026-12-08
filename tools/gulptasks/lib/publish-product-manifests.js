/*
 * Copyright (C) Highsoft AS
 */

const { formatLegacyProducts } = require('../dist-productsjs');
const { putS3Object } = require('./uploadS3');

async function readProducts(session) {
    const { Body, ETag } = await session.region.getObject({
        Bucket: session.bucket,
        Key: 'products.json'
    });
    const products = JSON.parse(await Body.transformToString());
    if (!products || typeof products !== 'object' || Array.isArray(products) ||
        Object.values(products).some(entry => !entry || typeof entry !== 'object' || Array.isArray(entry))) {
        throw new Error('Invalid products.json in ' + session.bucket);
    }
    return { products, ETag };
}

async function legacyWriteCondition(session) {
    try {
        const { ETag } = await session.region.headObject({
            Bucket: session.bucket,
            Key: 'products.js'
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
    const current = await readProductsIfPresent(session);
    if (current || (await legacyWriteCondition(session)).IfNoneMatch === '*') {
        return current;
    }
    // A concurrent release may have created both objects since our first GET.
    const initialized = await readProductsIfPresent(session);
    if (!initialized) {
        throw new Error(
            `Bucket ${session.bucket} contains products.js but no products.json. ` +
            'Restore products.json or migrate the legacy manifest with verified release metadata before retrying.'
        );
    }
    return initialized;
}

async function updateManifest(key, session, prepare) {
    for (let attempt = 1; ; ++attempt) {
        const { content, condition } = await prepare();
        if (!condition.IfMatch && condition.IfNoneMatch !== '*') {
            throw new Error('Missing S3 ETag for ' + key);
        }
        try {
            await putS3Object(key, content, condition, session);
            return;
        } catch (error) {
            const status = error.$metadata?.httpStatusCode;
            if (attempt >= 5 || (status !== 412 && status !== 409)) {
                throw error;
            }
        }
    }
}

async function publishProductManifests(session, updates) {
    await updateManifest('products.json', session, async () => {
        const current = await readManifestBase(session);
        const products = { ...current?.products, ...updates };
        return {
            content: JSON.stringify(products, null, 4) + '\n',
            condition: current ? { IfMatch: current.ETag } : { IfNoneMatch: '*' }
        };
    });

    await updateManifest('products.js', session, async () => {
        // Observe the destination before reading JSON. A newer projection will
        // then either be included in our read or cause our write to conflict.
        const condition = await legacyWriteCondition(session);
        const { products } = await readProducts(session);
        return { content: formatLegacyProducts(products), condition };
    });
}

module.exports = { publishProductManifests, readManifestBase };
