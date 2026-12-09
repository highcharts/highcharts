import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const Cloudflare = require('cloudflare');
const { S3 } = require('@aws-sdk/client-s3');
const { version } = require('../gulptasks/dashboards/build-properties.json');
require('../gulptasks/dist-upload-code');
const upload = require('gulp').task('dist-upload-code').unwrap();

test('publishes ZIPs, checksums and CDN purges in release order', async t => {
    const cwd = process.cwd();
    const root = await mkdtemp(join(tmpdir(), 'highcharts-upload-'));
    process.chdir(root);
    t.after(async () => {
        process.chdir(cwd);
        await rm(root, { recursive: true, force: true });
    });
    const argv = { product: 'Dashboards', useGitIgnoreMe: true };
    t.mock.getter(require('yargs'), 'argv', () => argv);

    const dist = 'build/dist';
    const base = 'https://code.highcharts.com/';
    const file = `Highcharts-Dashboards-${version}.zip`;
    const latest = 'zips/Highcharts-Dashboards-latest.zip';
    const digest = createHash('sha512').update('archive').digest('hex');
    await mkdir(`${dist}/dashboards/js-gzip`, { recursive: true });
    const scripts = Array.from({ length: 10 }, (_, i) => `script-${i}.js`);
    for (const script of scripts) {
        await writeFile(`${dist}/dashboards/js-gzip/${script}`, 'script');
    }
    await mkdir(`${dist}/dashboards/gfx`, { recursive: true });
    await writeFile(`${dist}/dashboards/gfx/marker.png`, 'marker');
    const [major, minor] = version.split('.');
    const assets = [...scripts, 'gfx/marker.png'];
    const mutableUrls = ['', major + '/', `${major}.${minor}/`].flatMap(
        prefix => assets.map(asset => `${base}dashboards/${prefix}${asset}`)
    );
    await writeFile(`${dist}/${file}`, 'archive');
    await writeFile(`${dist}/${file}.sha512`, `${digest}  ${file}\n`);
    await writeFile(`${dist}/products.js`, 'var products = {};');
    await writeFile(`${dist}/products.json`, JSON.stringify({
        'Highcharts Dashboards': { date: '', nr: version, zipURL: base + 'zips/' + file, zipSha512: digest }
    }));
    await writeFile('git-ignore-me.properties', [
        'amazon.s3.bucketname=test', 'cloudflare.zone=zone', 'cloudflare.token=test'
    ].join('\n'));

    const saved = new Map();
    const purges = [];
    let failure;
    let failedBatch;
    t.mock.method(S3.prototype, 'getObject', async ({ Key }) => {
        assert.equal(Key, 'products.json');
        const body = saved.get(Key)?.Body.toString() ?? '{}';
        return {
            ETag: '"' + createHash('sha256').update(body).digest('hex') + '"',
            Body: { transformToString: async () => body }
        };
    });
    t.mock.method(S3.prototype, 'headObject', async ({ Key }) => {
        if (!saved.has(Key)) {
            throw Object.assign(new Error('Missing ' + Key), {
                name: 'NotFound', $metadata: { httpStatusCode: 404 }
            });
        }
        const object = saved.get(Key);
        let metadata = object.Metadata;
        if (Key === latest && failure === 'missing digest') {
            metadata = {};
        } else if (Key === latest && failure === 'invalid digest') {
            metadata = { sha512: 'invalid' };
        }
        return {
            ETag: '"' + createHash('sha256').update(object.Body).digest('hex') + '"',
            Metadata: metadata
        };
    });
    const putObject = t.mock.method(S3.prototype, 'putObject', async params => {
        if (failure === 'script upload' && params.Key === 'dashboards/' + scripts[0]) {
            throw new Error('script upload failed');
        }
        if (failure === 'Grid asset upload' && params.Key === 'grid-lite/script.js') {
            throw new Error('Grid Lite asset upload failed');
        }
        if (failure === 'ZIP upload' && params.Key === latest) {
            throw new Error('ZIP upload failed');
        }
        if (params.Key.endsWith('.sha512')) {
            assert.ok(saved.has(params.Key.slice(0, -7)), 'ZIP upload must complete first');
        }
        await new Promise(resolve => setImmediate(resolve));
        saved.set(params.Key, params);
    });
    t.mock.method(Cloudflare.prototype, 'fetchWithTimeout', async (url, request) => {
        assert.equal(new URL(url).pathname, '/client/v4/zones/zone/purge_cache');
        const { files } = JSON.parse(request.body);
        const firstLatestPurge = !purges.some(purge => purge.files.includes(base + latest));
        purges.push({ files, uploaded: new Set(saved.keys()) });
        if (failure === 'asset purge' && !failedBatch && files.some(f => mutableUrls.includes(f))) {
            failedBatch = files[0];
        }
        if (
            (failedBatch && files.includes(failedBatch)) ||
            (files.includes(base + latest) && (failure === 'ZIP purge' || firstLatestPurge)) ||
            (failure === 'manifest purge' && files.includes(base + 'products.json'))
        ) {
            return Response.json({ errors: [{ message: 'rate limited' }] }, {
                status: 429, headers: { 'retry-after-ms': '1' }
            });
        }
        return Response.json({ success: true, result: { id: 'zone' } });
    });

    t.beforeEach(() => {
        failure = void 0;
        failedBatch = void 0;
        saved.clear();
        purges.length = 0;
    });

    function assertAssetPurges() {
        const attempted = new Set(purges.flatMap(purge => purge.files));
        for (const target of mutableUrls) {
            assert.ok(attempted.has(target), `Missing purge for ${target}`);
        }
        for (const { files, uploaded } of purges) {
            assert.ok(files.length <= 30, 'A purge request may contain at most 30 URLs');
            for (const target of files) {
                assert.ok(uploaded.has(target.slice(base.length)), `Premature purge for ${target}`);
            }
        }
    }

    await t.test('purges uploaded assets and checksum pairs before the manifests', async () => {
        await upload();
        assertAssetPurges();
        assert.deepEqual(purges.at(-1).files, [base + 'products.js', base + 'products.json']);
        assert.equal(purges.filter(purge => purge.files.includes(base + latest)).length, 2);
        assert.ok(purges.some(({ files }) => files.includes(base + latest + '.sha512')));
        assert.ok(purges.some(({ files }) => files.includes(base + 'zips/' + file + '.sha512')));
        assert.equal(saved.get(latest).Metadata.sha512, digest);
        assert.equal(saved.get(latest + '.sha512').Body.toString(), `${digest}  Highcharts-Dashboards-latest.zip\n`);
        assert.match(saved.get(latest).ContentType, /^application\/zip/u);
        assert.match(saved.get(latest + '.sha512').ContentType, /^text\/plain/u);
        assert.equal(saved.get(latest).CacheControl, 'no-cache');
        assert.equal(saved.get(latest + '.sha512').CacheControl, 'no-cache');
    });

    async function assertInvalidLatestMetadata(reason) {
        failure = reason;
        await assert.rejects(upload(), /invalid SHA-512 metadata/u);
        assert.ok(saved.has(latest));
        assert.equal(saved.has('products.json'), false);
        assert.equal(saved.has('products.js'), false);
    }
    for (const reason of ['missing digest', 'invalid digest']) {
        await t.test('rejects a latest ZIP with ' + reason, () => assertInvalidLatestMetadata(reason));
    }

    await t.test('purges assets even when a ZIP upload fails', async () => {
        failure = 'ZIP upload';
        await assert.rejects(upload(), /ZIP upload failed/u);
        assertAssetPurges();
        assert.equal(saved.has(latest + '.sha512'), false);
        assert.equal(saved.has('products.json'), false);
    });

    await t.test('attempts remaining asset batches after a persistent 429 and rejects publication', async () => {
        failure = 'asset purge';
        await assert.rejects(upload(), error => {
            assert.equal(error.name, 'AggregateError');
            assert.equal(error.errors[0].cause.status, 429);
            assert.ok(error.errors[0].message.includes(failedBatch));
            return true;
        });
        assert.ok(failedBatch);
        assert.ok(purges.filter(({ files }) => files.includes(failedBatch)).length > 1);
        assertAssetPurges();
        assert.equal(saved.has('products.json'), false);
    });

    await t.test('rejects an exhausted ZIP purge after purging assets', async () => {
        failure = 'ZIP purge';
        await assert.rejects(upload(), { status: 429 });
        assertAssetPurges();
        assert.equal(saved.has('products.json'), false);
    });

    await t.test('reports a failed manifest purge', async () => {
        failure = 'manifest purge';
        await assert.rejects(upload(), { status: 429 });
        assert.ok(saved.has('products.json'));
    });

    await t.test('purges successful mutable writes before reporting a partial asset upload', async () => {
        failure = 'script upload';
        await assert.rejects(upload(), /script upload failed/u);
        const failed = base + 'dashboards/' + scripts[0];
        const assetPurges = purges.filter(({ files }) => files.some(url => mutableUrls.includes(url)));
        assert.deepEqual(
            assetPurges.flatMap(({ files }) => files).sort(),
            mutableUrls.filter(url => url !== failed).sort()
        );
        for (const { files, uploaded } of assetPurges) {
            for (const url of files) {
                assert.ok(uploaded.has(url.slice(base.length)), 'Purge must follow completed upload');
            }
        }
        assert.equal(saved.has(latest), false);
        assert.equal(saved.has('products.js'), false);
        assert.equal(saved.has('products.json'), false);
    });

    for (const { name, directory, cdn, release, aliases, skipRoot } of [
        {
            name: 'Highcharts',
            directory: 'highcharts',
            cdn: '',
            release: '13.1.1',
            aliases: ['', '13/', '13.1/'],
            skipRoot: false
        },
        {
            name: 'Highcharts Stock',
            directory: 'highstock',
            cdn: 'stock/',
            release: '13.1.1-rc.2',
            aliases: ['13-rc.2/', '13.1-rc.2/'],
            skipRoot: true
        }
    ]) {
        await t.test(`purges only mutable asset paths for ${name} ${release}`, async subtest => {
            const properties = require('../../build-properties.json');
            const previousVersion = properties.version;
            subtest.after(() => {
                properties.version = previousVersion;
                delete argv.products;
                delete argv.skipRoot;
                argv.product = 'Dashboards';
            });
            properties.version = release;
            argv.product = 'Highcharts';
            argv.products = name;
            argv.skipRoot = skipRoot;

            const directoryPath = `${dist}/${directory}`;
            await mkdir(`${directoryPath}/js-gzip`, { recursive: true });
            await mkdir(`${directoryPath}/gfx`, { recursive: true });
            await writeFile(`${directoryPath}/js-gzip/script.js`, 'script');
            await writeFile(`${directoryPath}/gfx/marker.png`, 'marker');
            const zip = `${name.replaceAll(' ', '-')}-${release}.zip`;
            await writeFile(`${dist}/${zip}`, 'archive');
            await writeFile(`${dist}/${zip}.sha512`, `${digest}  ${zip}\n`);
            const products = {
                [name]: { date: '', nr: release, zipURL: base + 'zips/' + zip, zipSha512: digest }
            };
            await writeFile(`${dist}/products.json`, JSON.stringify(products));

            await upload();

            const assetNames = ['script.js', 'gfx/marker.png'];
            for (const asset of assetNames) {
                assert.ok(saved.has(`${cdn}${release}/${asset}`), 'Exact-version asset was uploaded');
            }
            const purgedAssets = purges.flatMap(({ files }) => files)
                .filter(url => assetNames.some(asset => url.endsWith('/' + asset)));
            const expected = aliases.flatMap(alias => assetNames.map(asset => base + cdn + alias + asset));
            assert.deepEqual(purgedAssets.sort(), expected.sort());
        });
    }

    argv.product = 'Grid';
    argv.skipRoot = true;
    const grid = require('../gulptasks/grid/build-properties.json');
    await mkdir(`${dist}/grid-lite/js-gzip`, { recursive: true });
    for (const edition of ['Lite', 'Pro']) {
        const name = `Highcharts-Grid-${edition}-${grid.version}.zip`;
        await writeFile(`${dist}/${name}`, 'archive');
        await writeFile(`${dist}/${name}.sha512`, `${digest}  ${name}\n`);
    }
    const writesBefore = putObject.mock.callCount();
    await assert.rejects(upload(), /Missing folder build\/dist\/grid-pro\/js-gzip/u);
    assert.equal(putObject.mock.callCount(), writesBefore);

    await t.test('waits for all Grid asset purges and withholds both latest ZIPs when Lite fails', async () => {
        delete argv.skipRoot;
        failure = 'Grid asset upload';
        const products = {};
        for (const [product, { distpath }] of Object.entries(grid.products)) {
            const directory = dist + distpath + '/js-gzip';
            await mkdir(directory, { recursive: true });
            await writeFile(directory + '/script.js', 'script');
            const zip = product.replaceAll(' ', '-') + '-' + grid.version + '.zip';
            products[product] = { date: '', nr: grid.version, zipURL: base + 'zips/' + zip, zipSha512: digest };
        }
        await writeFile(dist + '/products.json', JSON.stringify(products));

        const firstCall = putObject.mock.callCount();
        await assert.rejects(upload(), /Grid Lite asset upload failed/u);

        const [gridMajor, gridMinor] = grid.version.split('.');
        const proAliases = ['', gridMajor + '/', `${gridMajor}.${gridMinor}/`];
        for (const prefix of proAliases) {
            const key = 'grid-pro/' + prefix + 'script.js';
            assert.ok(purges.some(({ files, uploaded }) => uploaded.has(key) && files.includes(base + key)),
                'Grid Pro upload and purge must complete before the task rejects: ' + key);
        }
        const writes = putObject.mock.calls.slice(firstCall).map(call => call.arguments[0].Key);
        assert.deepEqual(writes.filter(key => key.includes('-latest.zip') || key.startsWith('products.')), []);
    });
});
