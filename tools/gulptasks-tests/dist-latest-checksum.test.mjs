import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { S3 } = require('@aws-sdk/client-s3');
const properties = require('../gulptasks/dashboards/build-properties.json');
require('../gulptasks/dist-upload-code');
const upload = require('gulp').task('dist-upload-code').unwrap();

test('overlapping releases publish a matching latest ZIP and checksum', async t => {
    const cwd = process.cwd();
    const version = properties.version;
    const root = await mkdtemp(join(tmpdir(), 'highcharts-latest-checksum-'));
    process.chdir(root);
    t.after(async () => {
        properties.version = version;
        process.chdir(cwd);
        await rm(root, { recursive: true, force: true });
    });
    t.mock.getter(require('yargs'), 'argv', () => ({ product: 'Dashboards', bucket: 'release' }));
    const product = 'Highcharts Dashboards';
    const latest = 'Highcharts-Dashboards-latest.zip';
    const alias = 'zips/' + latest;
    const sidecar = alias + '.sha512';
    function digest(bytes) {
        return createHash('sha512').update(bytes).digest('hex');
    }
    const dist = 'build/dist';
    await mkdir(dist + '/dashboards/js-gzip', { recursive: true });

    async function publish(nr, bytes) {
        properties.version = nr;
        const filename = 'Highcharts-Dashboards-' + nr + '.zip';
        await writeFile(dist + '/' + filename, bytes);
        await writeFile(dist + '/' + filename + '.sha512', digest(bytes) + '  ' + filename + '\n');
        await writeFile(dist + '/products.json', JSON.stringify({
            [product]: { nr, zipURL: 'https://code.highcharts.com/zips/' + filename, zipSha512: digest(bytes) }
        }));
        await upload();
    }

    const objects = new Map();
    function s3Error(name, status) {
        return Object.assign(new Error(name), { name, $metadata: { httpStatusCode: status } });
    }
    function save(Key, Body, Metadata) {
        const ETag = '"' + createHash('sha256').update(Body).digest('hex') + '"';
        objects.set(Key, { bytes: Buffer.from(Body), ETag, Metadata });
        return { ETag };
    }
    t.mock.method(S3.prototype, 'headObject', async ({ Key }) => {
        const object = objects.get(Key);
        if (!object) {
            throw s3Error('NotFound', 404);
        }
        return { ETag: object.ETag, Metadata: object.Metadata };
    });
    t.mock.method(S3.prototype, 'getObject', async ({ Key }) => {
        const object = objects.get(Key);
        if (!object) {
            throw s3Error('NoSuchKey', 404);
        }
        return {
            ETag: object.ETag,
            Metadata: object.Metadata,
            Body: { transformToString: async () => object.bytes.toString() }
        };
    });

    let beforeSidecar;
    t.mock.method(S3.prototype, 'putObject', async ({ Key, Body, Metadata, IfMatch, IfNoneMatch }) => {
        if (Key === sidecar && beforeSidecar) {
            const concurrentRelease = beforeSidecar;
            beforeSidecar = void 0;
            await concurrentRelease();
        }
        const current = objects.get(Key);
        if ((IfNoneMatch === '*' && current) || (IfMatch && current?.ETag !== IfMatch)) {
            throw s3Error('PreconditionFailed', 412);
        }
        return save(Key, Body, Metadata);
    });

    const scenarios = [
        ['both releases change the digest', ['second archive']],
        ['the second release restores the original digest', ['original archive']],
        ['a third release finishes during repair', ['second archive', 'third archive']]
    ];
    async function checkOverlap(overlappingArchives) {
        objects.clear();
        await publish('4.0.0', Buffer.from('original archive'));

        let completed = 0;
        async function overlap() {
            const bytes = Buffer.from(overlappingArchives[completed]);
            await publish(`4.${completed + 2}.0`, bytes);
            if (++completed < overlappingArchives.length) {
                beforeSidecar = overlap;
            }
        }
        // Finish the competing release before S3 commits the paused PUT.
        beforeSidecar = overlap;
        await publish('4.1.0', Buffer.from('delayed archive'));

        assert.equal(completed, overlappingArchives.length);
        const expected = Buffer.from(overlappingArchives.at(-1));
        assert.deepEqual(objects.get(alias).bytes, expected);
        assert.equal(objects.get(sidecar).bytes.toString(), digest(expected) + '  ' + latest + '\n');
    }
    for (const [scenario, overlappingArchives] of scenarios) {
        await t.test(scenario, () => checkOverlap(overlappingArchives));
    }
});
