import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { S3 } = require('@aws-sdk/client-s3');
const properties = require('../gulptasks/dashboards/build-properties.json');
require('../gulptasks/dist-upload-code');
const upload = require('gulp').task('dist-upload-code').unwrap();

test('overlapping releases publish matching latest ZIPs, checksums and manifests', async t => {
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

    async function publish(nr, archive) {
        const bytes = Buffer.from(archive);
        properties.version = nr;
        const filename = 'Highcharts-Dashboards-' + nr + '.zip';
        await writeFile(dist + '/' + filename, bytes);
        await writeFile(dist + '/' + filename + '.sha512', digest(bytes) + '  ' + filename + '\n');
        await writeFile(dist + '/products.json', JSON.stringify({
            [product]: { date: '', nr, zipURL: 'https://code.highcharts.com/zips/' + filename, zipSha512: digest(bytes) }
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
    let failAliasRead;
    t.mock.method(S3.prototype, 'headObject', async ({ Key }) => {
        if (Key === alias && failAliasRead) {
            const error = failAliasRead;
            failAliasRead = void 0;
            throw error;
        }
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
            Body: Object.assign(Readable.from([object.bytes]), {
                transformToString: async () => object.bytes.toString()
            })
        };
    });

    let beforePut;
    t.mock.method(S3.prototype, 'putObject', async ({ Key, Body, Metadata, IfMatch, IfNoneMatch }) => {
        if (beforePut?.key === Key) {
            const { publishWinner } = beforePut;
            beforePut = void 0;
            await publishWinner();
        }
        const current = objects.get(Key);
        if ((IfNoneMatch === '*' && current) || (IfMatch && current?.ETag !== IfMatch)) {
            throw s3Error('PreconditionFailed', 412);
        }
        return save(Key, Body, Metadata);
    });

    const initial = ['4.0.0', 'original archive'];
    const delayed = ['4.1.0', 'delayed archive'];
    const second = ['4.2.0', 'second archive'];
    const scenarios = [
        ['both releases change the digest', sidecar, [second]],
        ['the second release restores the original digest', sidecar, [['4.2.0', initial[1]]]],
        ['the second release has identical ZIP bytes', sidecar, [['4.2.0', delayed[1]]]],
        ['a third release finishes during repair', sidecar, [second, ['4.3.0', 'third archive']]],
        ['the winner publishes after the manifest read', 'products.json', [second]],
        ['a retry restores the original manifest during the JSON write', 'products.json', [initial]],
        ['a retry restores the original projection during the legacy write', 'products.js', [initial]]
    ];
    async function checkOverlap(key, releases) {
        objects.clear();
        await publish(...initial);

        let completed = 0;
        async function overlap() {
            await publish(...releases[completed]);
            if (++completed < releases.length) {
                beforePut = { key, publishWinner: overlap };
            }
        }
        // Finish the competing release before S3 commits the paused PUT.
        beforePut = { key, publishWinner: overlap };
        await publish(...delayed);

        assert.equal(completed, releases.length);
        const [nr, archive] = releases.at(-1);
        const expected = Buffer.from(archive);
        assert.deepEqual(objects.get(alias).bytes, expected);
        assert.equal(objects.get(sidecar).bytes.toString(), digest(expected) + '  ' + latest + '\n');
        const releaseId = objects.get(alias).Metadata.releaseid;
        assert.equal(typeof releaseId, 'string');
        const products = JSON.parse(objects.get('products.json').bytes);
        assert.deepEqual(products[product], {
            date: '',
            nr,
            zipURL: `https://code.highcharts.com/zips/Highcharts-Dashboards-${nr}.zip`,
            zipSha512: digest(expected),
            zipReleaseId: releaseId
        });
        const legacy = objects.get('products.js').bytes.toString();
        assert.deepEqual(JSON.parse(legacy.slice('var products = '.length))[product], { date: '', nr });
    }
    for (const [scenario, key, releases] of scenarios) {
        await t.test(scenario, () => checkOverlap(key, releases));
    }

    await t.test('a delayed checksum write preserves a completed release when the next alias read fails', async () => {
        objects.clear();
        await publish(...initial);
        const readError = s3Error('ServiceUnavailable', 503);
        beforePut = {
            key: sidecar,
            async publishWinner() {
                await publish(...second);
                failAliasRead = readError;
            }
        };

        await assert.rejects(publish(...delayed), readError);

        assert.deepEqual(objects.get(alias).bytes, Buffer.from(second[1]));
        assert.equal(objects.get(sidecar).bytes.toString(), digest(second[1]) + '  ' + latest + '\n');
        assert.equal(JSON.parse(objects.get('products.json').bytes)[product].nr, second[0]);
    });
});
