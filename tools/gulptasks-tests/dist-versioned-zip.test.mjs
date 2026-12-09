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
const { version } = require('../gulptasks/dashboards/build-properties.json');
require('../gulptasks/dist-upload-code');
const upload = require('gulp').task('dist-upload-code').unwrap();

test('versioned ZIPs are immutable across uploads', async t => {
    const root = await mkdtemp(join(tmpdir(), 'highcharts-versioned-zip-'));
    const cwd = process.cwd();
    process.chdir(root);
    t.after(async () => {
        process.chdir(cwd);
        await rm(root, { recursive: true, force: true });
    });
    const argv = { product: 'Dashboards', bucket: 'release', skipRoot: true };
    t.mock.getter(require('yargs'), 'argv', () => argv);
    const dist = 'build/dist';
    const name = `Highcharts-Dashboards-${version}.zip`;
    const key = 'zips/' + name;
    const sidecar = key + '.sha512';
    const local = Buffer.from([0x50, 0x4b, 0xff, 0x00]);
    const previous = Buffer.from([0x50, 0x4b, 0xfe, 0x00]);
    function checksum(bytes) {
        return createHash('sha512').update(bytes).digest('hex');
    }
    function line(bytes) {
        return `${checksum(bytes)}  ${name}\n`;
    }
    function manifest(bytes) {
        return JSON.stringify({
            'Highcharts Dashboards': { date: '', nr: version, zipURL: 'https://code.highcharts.com/' + key, zipSha512: checksum(bytes) }
        });
    }
    async function preparePackage(directory, filename) {
        const path = `${dist}/${directory}`;
        await mkdir(path + '/js-gzip', { recursive: true });
        await writeFile(path + '/js-gzip/script.js', 'script');
        await mkdir(path + '/gfx');
        await writeFile(path + '/gfx/image.png', local);
        await writeFile(dist + '/' + filename, local);
        await writeFile(dist + '/' + filename + '.sha512', `${checksum(local)}  ${filename}\n`);
    }
    await preparePackage('dashboards', name);
    await writeFile(dist + '/products.json', manifest(local));

    const objects = new Map();
    let beforePut;
    const committed = [];
    function save(target, body, metadata) {
        const bytes = Buffer.from(body);
        const ETag = '"' + createHash('md5').update(bytes).digest('hex') + '"';
        objects.set(target, { bytes, ETag, Metadata: metadata });
    }
    function error(code, status) {
        return Object.assign(new Error(code), { name: code, $metadata: { httpStatusCode: status } });
    }
    t.beforeEach(() => {
        argv.skipRoot = true;
        objects.clear();
        beforePut = void 0;
        committed.length = 0;
    });
    t.mock.method(S3.prototype, 'headObject', async ({ Key }) => {
        if (!objects.has(Key)) {
            throw error('NotFound', 404);
        }
        return objects.get(Key);
    });
    t.mock.method(S3.prototype, 'getObject', async ({ Key }) => {
        if (!objects.has(Key)) {
            throw error('NoSuchKey', 404);
        }
        const stored = objects.get(Key);
        const Body = Object.assign(Readable.from([stored.bytes]), {
            transformToByteArray: async () => stored.bytes,
            transformToString: async () => stored.bytes.toString()
        });
        return { ...stored, Body };
    });
    t.mock.method(S3.prototype, 'putObject', async ({ Key, Body, Metadata, IfNoneMatch, IfMatch }) => {
        beforePut?.(Key);
        const stored = objects.get(Key);
        if ((IfNoneMatch === '*' && stored) || (IfMatch && IfMatch !== stored?.ETag)) {
            throw error('PreconditionFailed', 412);
        }
        committed.push(Key);
        save(Key, Body, Metadata);
        return { ETag: objects.get(Key).ETag };
    });

    for (const skipRoot of [true, false]) {
        await t.test(`rejects different bytes on a ${skipRoot ? 'version-only' : 'root'} upload`, async () => {
            argv.skipRoot = skipRoot;
            save(key, previous);
            save(sidecar, line(previous));
            save('products.json', manifest(previous));
            await assert.rejects(upload(), /already exists with different bytes/u);
            assert.deepEqual(committed, []);
            assert.deepEqual(objects.get(key).bytes, previous);
            assert.equal(objects.get(sidecar).bytes.toString(), line(previous));
            assert.equal(objects.get('products.json').bytes.toString(), manifest(previous));
            assert.ok(!objects.has('zips/Highcharts-Dashboards-latest.zip'));
        });
    }
    await t.test('accepts an identical existing archive with no checksum metadata or sidecar', async () => {
        save(key, local);
        await upload();
        assert.ok(!committed.includes(key));
        assert.equal(objects.get(sidecar).bytes.toString(), line(local));
    });
    await t.test('propagates a failed read of the existing ZIP without publishing assets', async context => {
        save(key, local);
        const readError = new Error('interrupted body');
        context.mock.method(S3.prototype, 'getObject', async ({ Key }) => {
            assert.equal(Key, key);
            return {
                Body: Readable.from((async function *() {
                    yield local.subarray(0, 2);
                    throw readError;
                }()))
            };
        });
        await assert.rejects(upload(), readError);
        assert.deepEqual(committed, []);
    });
    await t.test('finishes an interrupted first publication without rewriting the ZIP', async () => {
        beforePut = target => {
            if (target === sidecar) {
                throw error('AccessDenied', 403);
            }
        };
        await assert.rejects(upload(), { name: 'AccessDenied' });
        assert.deepEqual(objects.get(key).bytes, local);
        assert.ok(!objects.has(sidecar));
        beforePut = void 0;
        await upload();
        await upload();
        assert.equal(committed.filter(target => target === key).length, 1);
        assert.equal(objects.get(sidecar).bytes.toString(), line(local));
    });
    await t.test('retries a conditional conflict without overwriting its winner', async () => {
        let attempts = 0;
        beforePut = target => {
            if (target === key && ++attempts === 1) {
                save(key, local);
                throw error('ConditionalRequestConflict', 409);
            }
        };
        await upload();
        assert.ok(attempts >= 2);
        assert.ok(!committed.includes(key));
        assert.equal(objects.get(sidecar).bytes.toString(), line(local));
    });
    await t.test('preserves a different archive winning the first conditional write', async () => {
        beforePut = target => {
            if (target === key) {
                beforePut = void 0;
                save(key, previous);
                save(sidecar, line(previous));
            }
        };
        await assert.rejects(upload(), /already exists with different bytes/u);
        assert.deepEqual(committed, []);
        assert.deepEqual(objects.get(key).bytes, previous);
        assert.equal(objects.get(sidecar).bytes.toString(), line(previous));
    });
    await t.test('a conflicting Grid Pro archive stops mutable uploads for both editions', async () => {
        argv.product = 'Grid';
        argv.skipRoot = false;
        const grid = require('../gulptasks/grid/build-properties.json');
        const gridManifest = {};
        for (const [product, { distpath }] of Object.entries(grid.products)) {
            const filename = `${product.replaceAll(' ', '-')}-${grid.version}.zip`;
            await preparePackage(distpath.slice(1), filename);
            gridManifest[product] = {
                date: '', nr: grid.version, zipURL: 'https://code.highcharts.com/zips/' + filename, zipSha512: checksum(local)
            };
        }
        await writeFile(dist + '/products.json', JSON.stringify(gridManifest));
        const lite = `zips/Highcharts-Grid-Lite-${grid.version}.zip`;
        const pro = `zips/Highcharts-Grid-Pro-${grid.version}.zip`;
        save(pro, previous);
        save('products.json', manifest(previous));
        await assert.rejects(upload(), /already exists with different bytes/u);
        assert.deepEqual(committed, [lite, lite + '.sha512']);
        assert.deepEqual(objects.get(pro).bytes, previous);
        assert.equal(objects.get('products.json').bytes.toString(), manifest(previous));
    });
});
