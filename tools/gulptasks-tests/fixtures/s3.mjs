import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';

const require = createRequire(import.meta.url);
const { S3 } = require('@aws-sdk/client-s3');

export function s3Error(name, status) {
    return Object.assign(new Error(name), { name, $metadata: { httpStatusCode: status } });
}

export function mockS3(t, { beforeGet, beforeHead, beforePut } = {}) {
    const objects = new Map();
    const committed = [];

    function save(key, body, metadata) {
        const bytes = Buffer.from(body);
        const ETag = '"' + createHash('sha256').update(bytes).digest('hex') + '"';
        objects.set(key, { bytes, ETag, Metadata: metadata });
        return { ETag };
    }

    t.mock.method(S3.prototype, 'headObject', async ({ Key }) => {
        beforeHead?.(Key);
        const object = objects.get(Key);
        if (!object) {
            throw s3Error('NotFound', 404);
        }
        return { ETag: object.ETag, Metadata: object.Metadata };
    });

    t.mock.method(S3.prototype, 'getObject', async ({ Key }) => {
        beforeGet?.(Key);
        const object = objects.get(Key);
        if (!object) {
            throw s3Error('NoSuchKey', 404);
        }
        const { bytes, ETag, Metadata } = object;
        const Body = Object.assign(Readable.from([bytes]), {
            transformToByteArray: async () => bytes,
            transformToString: async () => bytes.toString()
        });
        return { Body, ETag, Metadata };
    });

    const putObject = t.mock.method(S3.prototype, 'putObject', async input => {
        const competingWrite = beforePut?.(input);
        if (competingWrite) {
            await competingWrite;
        }
        const { Key, Body, Metadata, IfMatch, IfNoneMatch } = input;
        const current = objects.get(Key);
        if ((IfNoneMatch === '*' && current) || (IfMatch && current?.ETag !== IfMatch)) {
            throw s3Error('PreconditionFailed', 412);
        }
        const result = save(Key, Body, Metadata);
        committed.push(Key);
        return result;
    });

    return { objects, save, committed, putObject };
}
