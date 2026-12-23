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
const { putS3Object } = require('../gulptasks/lib/uploadS3');
const { version } = require('../gulptasks/dashboards/build-properties.json');
require('../gulptasks/dist-upload-code');
const upload = require('gulp').task('dist-upload-code').unwrap();

test('sends conditional PUT headers through the S3 SDK', async t => {
    const requests = [];
    const region = new S3({
        region: 'eu-west-1',
        credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
        // Inspect the serialized request without contacting S3.
        requestHandler: {
            async handle(request) {
                requests.push(request.headers);
                return { response: { statusCode: 200, headers: {} } };
            }
        }
    });
    t.after(() => region.destroy());
    const session = { bucket: 'test-bucket', region };
    const content = Buffer.from('test');
    await putS3Object('release.zip', content, { IfNoneMatch: '*' }, session);
    await putS3Object('products.json', content, { IfMatch: '"current"' }, session);

    assert.equal(requests[0]['if-none-match'], '*');
    assert.equal(requests[1]['if-match'], '"current"');
});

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
    const versioned = 'zips/' + file;
    const latest = 'zips/Highcharts-Dashboards-latest.zip';
    const digest = createHash('sha512').update('archive').digest('hex');
    await mkdir(`${dist}/dashboards/js-gzip`, { recursive: true });
    const scripts = Array.from({ length: 20 }, (_, i) => `script-${i}.js`);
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
    const versionedUrls = [versioned, versioned + '.sha512'].map(key => base + key);
    const releaseUrls = [
        ...versionedUrls, ...mutableUrls,
        ...[latest, latest + '.sha512', 'products.json', 'products.js'].map(key => base + key)
    ];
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
    const failedBatches = new Map();
    let failPurgeBatches;
    let failedWrite;
    let invalidLatestMetadata;
    t.mock.method(S3.prototype, 'getObject', async ({ Key }) => {
        if (Key === versioned) {
            return { Body: [saved.get(Key).Body] };
        }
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
        if (Key === latest && invalidLatestMetadata === 'missing digest') {
            metadata = {};
        } else if (Key === latest && invalidLatestMetadata === 'invalid digest') {
            metadata = { sha512: 'invalid' };
        }
        return {
            ETag: '"' + createHash('sha256').update(object.Body).digest('hex') + '"',
            Metadata: metadata
        };
    });
    const putObject = t.mock.method(S3.prototype, 'putObject', async params => {
        if (params.Key === failedWrite) {
            throw new Error('S3 upload failed for ' + failedWrite);
        }
        if (params.IfNoneMatch === '*' && saved.has(params.Key)) {
            throw Object.assign(new Error('Already exists: ' + params.Key), {
                $metadata: { httpStatusCode: 412 }
            });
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
        purges.push({ files, uploaded: new Set(saved.keys()), writes: putObject.mock.callCount() });
        if (failedBatches.size < failPurgeBatches || failedBatches.has(files[0])) {
            failedBatches.set(files[0], files);
            return Response.json({ errors: [{ message: 'rate limited' }] }, {
                status: 429, headers: { 'retry-after-ms': '1' }
            });
        }
        return Response.json({ success: true, result: { id: 'zone' } });
    });

    t.beforeEach(() => {
        failPurgeBatches = 0;
        failedBatches.clear();
        failedWrite = void 0;
        invalidLatestMetadata = void 0;
        saved.clear();
        purges.length = 0;
    });

    function assertPurges(expected, { retries = false } = {}) {
        const requested = purges.flatMap(purge => purge.files);
        assert.deepEqual((retries ? Array.from(new Set(requested)) : requested).sort(), expected.slice().sort());
        for (const { files, uploaded, writes } of purges) {
            assert.ok(files.length > 0 && files.length <= 30, 'A purge request must contain 1 to 30 URLs');
            assert.deepEqual(uploaded, new Set(saved.keys()), 'All uploads must settle before any purge');
            assert.equal(writes, putObject.mock.callCount(), 'No S3 writes should start after the first purge');
        }
    }

    await t.test('purges all release URLs after publishing archives, assets and manifests', async () => {
        await upload();
        assertPurges(releaseUrls);
        assert.equal(saved.get(latest).Metadata.sha512, digest);
        assert.equal(saved.get(latest + '.sha512').Body.toString(), `${digest}  Highcharts-Dashboards-latest.zip\n`);
        assert.match(saved.get(latest).ContentType, /^application\/zip/u);
        assert.match(saved.get(latest + '.sha512').ContentType, /^text\/plain/u);
        assert.equal(saved.get(latest).CacheControl, 'no-cache');
        assert.equal(saved.get(latest + '.sha512').CacheControl, 'no-cache');
    });

    await t.test('purges a verified existing versioned ZIP on retry', async () => {
        const existing = { Body: Buffer.from('archive') };
        saved.set(versioned, existing);
        await upload();
        assert.equal(saved.get(versioned), existing);
        assertPurges(releaseUrls);
    });

    async function assertInvalidLatestMetadata(reason) {
        invalidLatestMetadata = reason;
        await assert.rejects(upload(), /invalid SHA-512 metadata/u);
        assert.ok(saved.has(latest));
        assert.equal(saved.has('products.json'), false);
        assert.equal(saved.has('products.js'), false);
    }
    for (const reason of ['missing digest', 'invalid digest']) {
        await t.test('rejects a latest ZIP with ' + reason, () => assertInvalidLatestMetadata(reason));
    }

    await t.test('purges assets even when a ZIP upload fails', async () => {
        failedWrite = latest;
        await assert.rejects(upload(), /S3 upload failed/u);
        assertPurges([...versionedUrls, ...mutableUrls]);
        assert.equal(saved.has(latest), false);
        assert.equal(saved.has(latest + '.sha512'), false);
        assert.equal(saved.has('products.json'), false);
    });

    await t.test('drains the purge queue and reports every URL in failed batches after publication', async () => {
        failPurgeBatches = 2;
        await assert.rejects(upload(), error => {
            assert.equal(error.name, 'AggregateError');
            assert.equal(error.errors.length, failPurgeBatches);
            for (const files of failedBatches.values()) {
                assert.ok(purges.filter(purge => purge.files[0] === files[0]).length > 1);
            }
            assert.deepEqual(
                new Set(error.message.match(/https:\/\/code\.highcharts\.com\/[^\s,]+/gu)),
                new Set(Array.from(failedBatches.values()).flat())
            );
            assert.ok(error.errors.every(failure => failure.cause.status === 429));
            return true;
        });
        assert.equal(failedBatches.size, failPurgeBatches);
        assertPurges(releaseUrls, { retries: true });
        assert.ok(purges.some(({ files }) => !failedBatches.has(files[0])));
        assert.ok(saved.has('products.json'));
        assert.ok(saved.has('products.js'));
    });

    async function assertPartialWrite(key, expected) {
        failedWrite = key;
        await assert.rejects(upload(), { message: 'S3 upload failed for ' + key });
        assertPurges(expected);
        assert.equal(saved.has(key), false);
        assert.equal(saved.has('products.json'), key === 'products.js');
    }

    for (const [key, expected] of [
        [versioned + '.sha512', [base + versioned]],
        [latest + '.sha512', [...versionedUrls, ...mutableUrls, base + latest]],
        ['products.js', releaseUrls.filter(url => url !== base + 'products.js')]
    ]) {
        await t.test('purges successful writes after an S3 failure for ' + key, () =>
            assertPartialWrite(key, expected));
    }

    await t.test('reports both S3 and purge failures after a partial release', async () => {
        failedWrite = versioned + '.sha512';
        failPurgeBatches = 1;
        await assert.rejects(upload(), error => {
            assert.equal(error.name, 'AggregateError');
            assert.equal(error.errors.length, 2);
            assert.ok(error.message.includes('S3 upload failed for ' + failedWrite));
            assert.ok(error.message.includes(base + versioned));
            return true;
        });
        assertPurges([base + versioned], { retries: true });
        assert.deepEqual([...saved.keys()], [versioned], 'Dependent uploads must not start');
    });

    await t.test('purges successful mutable writes before reporting a partial asset upload', async () => {
        failedWrite = 'dashboards/' + scripts[0];
        await assert.rejects(upload(), /S3 upload failed/u);
        assertPurges([...versionedUrls, ...mutableUrls.filter(url => url !== base + failedWrite)]);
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

    await t.test('purges successful Grid asset writes and withholds both latest ZIPs when Lite fails', async () => {
        delete argv.skipRoot;
        failedWrite = 'grid-lite/script.js';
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
        await assert.rejects(upload(), /S3 upload failed for grid-lite/u);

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
