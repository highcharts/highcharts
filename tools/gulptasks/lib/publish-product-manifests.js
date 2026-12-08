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

async function publishProductManifests(session, manifest, selectedNames) {
    const updates = Object.fromEntries(selectedNames.map(name => [name, manifest[name]]));

    await updateManifest('products.json', session, async () => {
        let current;
        try {
            current = await readProducts(session);
        } catch (error) {
            if (error.name !== 'NoSuchKey' || error.$metadata?.httpStatusCode !== 404) {
                throw error;
            }
            const legacy = await legacyWriteCondition(session);
            if (legacy.IfNoneMatch === '*') {
                return {
                    content: JSON.stringify(manifest, null, 4) + '\n',
                    condition: { IfNoneMatch: '*' }
                };
            }
            // Another release may have created both objects since our GET.
            // If JSON is still missing, leave the existing legacy data intact.
            current = await readProducts(session);
        }
        const products = { ...current.products, ...updates };
        return {
            content: JSON.stringify(products, null, 4) + '\n',
            condition: { IfMatch: current.ETag }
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

module.exports = { publishProductManifests };
