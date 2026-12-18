import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { mockS3, s3Error } from './fixtures/s3.mjs';

const require = createRequire(import.meta.url);
const { S3 } = require('@aws-sdk/client-s3');
const Cloudflare = require('cloudflare');
const properties = require('../gulptasks/dashboards/build-properties.json');
require('../gulptasks/dist-upload-code');
const upload = require('gulp').task('dist-upload-code').unwrap();

const json = 'products.json';
const js = 'products.js';
const dashboards = 'Highcharts Dashboards';
const grid = 'Highcharts Grid Pro';

function legacy(products) {
    return Object.fromEntries(Object.entries(products).map(([name, { date, nr }]) =>
        [name, { date, nr }]));
}

test('merges release metadata against current S3 objects', async t => {
    const cwd = process.cwd();
    const root = await mkdtemp(join(tmpdir(), 'highcharts-release-manifests-'));
    process.chdir(root);
    t.after(async () => {
        process.chdir(cwd);
        await rm(root, { recursive: true, force: true });
    });
    const argv = { product: 'Dashboards', bucket: 'release' };
    t.mock.getter(require('yargs'), 'argv', () => argv);

    const directory = 'build/dist';
    async function prepareRelease(name, distpath, nr) {
        const zip = `${name.replaceAll(' ', '-')}-${nr}.zip`;
        const digest = createHash('sha512').update('archive').digest('hex');
        await mkdir(`${directory}/${distpath}/js-gzip`, { recursive: true });
        await writeFile(`${directory}/${distpath}/js-gzip/script.js`, 'script');
        await writeFile(`${directory}/${zip}`, 'archive');
        await writeFile(`${directory}/${zip}.sha512`, `${digest}  ${zip}\n`);
        return { date: '2026-12-08', nr, zipURL: 'https://code.highcharts.com/zips/' + zip, zipSha512: digest };
    }
    const release = await prepareRelease(dashboards, 'dashboards', properties.version);
    const olderGrid = { date: '2026-11-01', nr: '1.0.0' };
    const newerGrid = {
        date: '2026-12-08', nr: '2.0.0', zipSha512: 'b'.repeat(128), label: 'édition complète'
    };
    const originOnly = { date: '2026-10-01', nr: '5.0.0', custom: { label: '保留' } };
    const local = { [dashboards]: release, [grid]: olderGrid, 'Stale entry': olderGrid };
    await writeFile(`${directory}/${js}`, 'var products = ' + JSON.stringify(legacy(local)) + '\n');

    let beforeHead, beforePut, readError;
    const writes = [];
    const { objects, save, putObject } = mockS3(t, {
        beforeGet() {
            if (readError) {
                throw readError;
            }
        },
        beforeHead(key) {
            if (key === js) {
                beforeHead?.(key);
            }
        },
        beforePut({ Key, IfMatch, IfNoneMatch }) {
            if (Key !== js && Key !== json) {
                return;
            }
            writes.push(Key);
            beforePut?.(Key, IfNoneMatch);
            if (objects.has(Key)) {
                assert.ok(IfMatch || IfNoneMatch === '*', 'Existing manifests require a conditional write');
            } else {
                assert.equal(IfNoneMatch, '*');
            }
        }
    });

    function saveManifests(products) {
        save(json, JSON.stringify(products));
        save(js, 'var products = ' + JSON.stringify(legacy(products)) + '\n');
    }
    function currentJson() {
        return JSON.parse(objects.get(json).bytes);
    }
    function publishedEntry(name, entry) {
        const key = 'zips/' + name.replaceAll(' ', '-') + '-latest.zip';
        const { releaseid, sha512 } = objects.get(key).Metadata;
        assert.equal(sha512, entry.zipSha512);
        assert.ok(releaseid, 'Latest ZIP must identify its publishing release');
        return { ...entry, zipReleaseId: releaseid };
    }
    function assertManifests(expected) {
        assert.deepEqual(currentJson(), expected);
        const script = objects.get(js).bytes.toString();
        assert.ok(script.startsWith('var products = '));
        assert.deepEqual(JSON.parse(script.slice('var products = '.length)), legacy(expected));
    }

    const origin = { [grid]: olderGrid, 'Existing product': originOnly };
    t.beforeEach(async () => {
        await writeFile(`${directory}/${json}`, JSON.stringify(local));
        argv.product = 'Dashboards';
        delete argv.products;
        beforeHead = void 0;
        beforePut = void 0;
        readError = void 0;
        writes.length = 0;
        objects.clear();
        saveManifests(origin);
    });

    async function verifyConflictingRelease(key) {
        beforePut = target => {
            if (target === key) {
                beforePut = void 0;
                saveManifests({ ...currentJson(), [grid]: newerGrid });
            }
        };
        await upload();
        assert.ok(writes.filter(target => target === key).length >= 2, 'Must retry the conflict');
        assertManifests({ ...origin, [grid]: newerGrid, [dashboards]: publishedEntry(dashboards, release) });
    }
    for (const key of [json, js]) {
        await t.test(
            `preserves a competing Grid release during the ${key} write`,
            () => verifyConflictingRelease(key)
        );
    }

    await t.test('projects the JSON revision published just before the legacy ETag is read', async () => {
        beforeHead = target => {
            assert.equal(target, js);
            beforeHead = void 0;
            saveManifests({ ...currentJson(), [grid]: newerGrid });
        };
        await upload();
        assertManifests({ ...origin, [grid]: newerGrid, [dashboards]: publishedEntry(dashboards, release) });
    });

    await t.test('seeds an empty bucket with only the uploaded products', async () => {
        objects.clear();
        await upload();
        assertManifests({ [dashboards]: publishedEntry(dashboards, release) });
    });

    await t.test('accepts another release initializing both manifests during preflight', async () => {
        objects.clear();
        beforeHead = () => {
            beforeHead = void 0;
            saveManifests({ ...origin, [grid]: newerGrid });
        };
        await upload();
        assertManifests({ ...origin, [grid]: newerGrid, [dashboards]: publishedEntry(dashboards, release) });
    });

    await t.test('retries a bootstrap race against the winning Grid release', async () => {
        objects.clear();
        beforePut = (target, ifNoneMatch) => {
            assert.equal(target, json);
            assert.equal(ifNoneMatch, '*');
            beforePut = void 0;
            saveManifests({ ...origin, [grid]: newerGrid });
        };
        await upload();
        assert.ok(writes.filter(target => target === json).length >= 2);
        assertManifests({ ...origin, [grid]: newerGrid, [dashboards]: publishedEntry(dashboards, release) });
    });

    await t.test('rejects a legacy-only bucket before any S3 write or CDN purge', async context => {
        const purge = context.mock.method(Cloudflare.prototype, 'fetchWithTimeout', async () =>
            Response.json({ success: true, result: { id: 'zone' } }));
        await writeFile('git-ignore-me.properties', [
            'amazon.s3.bucketname=release', 'cloudflare.zone=zone', 'cloudflare.token=test'
        ].join('\n'));
        argv.useGitIgnoreMe = true;
        context.after(() => {
            delete argv.useGitIgnoreMe;
        });
        objects.delete(json);
        const previous = objects.get(js);
        const previousPuts = putObject.mock.callCount();
        await assert.rejects(upload(), error => {
            assert.match(error.message, /release/u);
            assert.match(error.message, /products\.js\b/u);
            assert.match(error.message, /products\.json/u);
            assert.match(error.message, /restore|migrat/iu);
            return true;
        });
        assert.equal(putObject.mock.callCount(), previousPuts);
        assert.equal(purge.mock.callCount(), 0);
        assert.equal(objects.get(js), previous);
        assert.ok(!objects.has(json));
    });

    await t.test('allows a version-only upload to a legacy-only bucket without reading manifests', async context => {
        objects.delete(json);
        const previous = objects.get(js);
        context.mock.method(S3.prototype, 'getObject', () => assert.fail('Unexpected S3 GET'));
        context.mock.method(S3.prototype, 'headObject', () => assert.fail('Unexpected S3 HEAD'));
        argv.skipRoot = true;
        context.after(() => {
            delete argv.skipRoot;
        });
        await upload();
        const base = 'zips/Highcharts-Dashboards-';
        assert.ok(objects.has(base + properties.version + '.zip'));
        assert.ok(objects.has(base + properties.version + '.zip.sha512'));
        assert.ok(!objects.has(base + 'latest.zip'));
        assert.ok(!objects.has(base + 'latest.zip.sha512'));
        assert.ok(!objects.has('dashboards/script.js'));
        assert.equal(objects.get(js), previous);
        assert.ok(!objects.has(json));
    });

    await t.test('leaves malformed origin JSON in place and rejects publication', async () => {
        save(json, '{broken');
        const previous = objects.get(js);
        await assert.rejects(upload());
        assert.deepEqual(writes, []);
        assert.equal(objects.get(json).bytes.toString(), '{broken');
        assert.equal(objects.get(js), previous);
    });

    await t.test('rejects a malformed build version before any upload even when the artifacts match', async context => {
        context.mock.property(properties, 'version', '4.2');
        const invalid = await prepareRelease(dashboards, 'dashboards', properties.version);
        await writeFile(`${directory}/${json}`, JSON.stringify({ [dashboards]: invalid }));

        const writesBefore = putObject.mock.callCount();
        await assert.rejects(upload(), /invalid version/iu);
        assert.equal(putObject.mock.callCount(), writesBefore);
    });

    await t.test('rejects a missing build version instead of falling back to package.json', async context => {
        context.mock.property(properties, 'version', '');
        const writesBefore = putObject.mock.callCount();
        await assert.rejects(upload(), /Missing build version for Dashboards/u);
        assert.equal(putObject.mock.callCount(), writesBefore);
    });

    await t.test('rejects missing local version before any upload', async () => {
        const incomplete = { ...release, nr: '' };
        await writeFile(`${directory}/${json}`, JSON.stringify({ [dashboards]: incomplete }));
        const writesBefore = putObject.mock.callCount();
        await assert.rejects(upload(), /Invalid date or version for Highcharts Dashboards/u);
        assert.equal(putObject.mock.callCount(), writesBefore);
    });

    await t.test('rejects a stale local version even when the ZIP URL and checksum match', async () => {
        const stale = { ...release, nr: '1.0.0' };
        await writeFile(`${directory}/${json}`, JSON.stringify({ [dashboards]: stale }));
        const writesBefore = putObject.mock.callCount();
        await assert.rejects(upload(), /products\.json does not match Highcharts-Dashboards-/u);
        assert.equal(putObject.mock.callCount(), writesBefore);
        assertManifests(origin);
    });

    await t.test('rejects an origin entry missing its date before any upload', async () => {
        save(json, JSON.stringify({ ...origin, [grid]: { nr: olderGrid.nr } }));
        const writesBefore = putObject.mock.callCount();
        await assert.rejects(upload(), /Invalid date or version for Highcharts Grid Pro/u);
        assert.equal(putObject.mock.callCount(), writesBefore);
    });

    await t.test('creates a missing legacy projection conditionally', async () => {
        objects.delete(js);
        await upload();
        assertManifests({ ...origin, [dashboards]: publishedEntry(dashboards, release) });
    });

    await t.test('stops after persistent conditional-write conflicts', async () => {
        beforePut = target => {
            assert.equal(target, json);
            assert.ok(writes.length <= 20, 'Manifest conflict retries must be bounded');
            throw s3Error('ConditionalRequestConflict', 409);
        };
        await assert.rejects(upload());
        assert.ok(writes.length >= 2 && writes.length <= 20);
        assert.ok(writes.every(target => target === json));
        assertManifests(origin);
    });

    await t.test('propagates access errors without falling back to the local snapshot', async () => {
        readError = s3Error('AccessDenied', 403);
        await assert.rejects(upload());
        assert.deepEqual(writes, []);
        assertManifests(origin);
    });
    await t.test('repairs an interrupted legacy update on rerun while retaining a newer Grid release', async () => {
        const previous = objects.get(js);
        beforePut = key => {
            if (key === js) {
                throw s3Error('AccessDenied', 403);
            }
        };
        await assert.rejects(upload(), { name: 'AccessDenied' });
        assert.deepEqual(currentJson(), { ...origin, [dashboards]: publishedEntry(dashboards, release) });
        assert.equal(objects.get(js), previous);

        save(json, JSON.stringify({ ...currentJson(), [grid]: newerGrid }));
        beforePut = void 0;
        await upload();
        assertManifests({ ...origin, [grid]: newerGrid, [dashboards]: publishedEntry(dashboards, release) });
    });

    await t.test('a Grid Pro-only release preserves the current Grid Lite metadata', async () => {
        const lite = 'Highcharts Grid Lite';
        const { version: gridVersion } = require('../gulptasks/grid/build-properties.json');
        const proRelease = await prepareRelease(grid, 'grid-pro', gridVersion);
        argv.product = 'Grid';
        argv.products = 'grid-pro';
        const current = { ...origin, [lite]: newerGrid };
        saveManifests(current);
        await writeFile(`${directory}/${json}`, JSON.stringify({ [grid]: proRelease, [lite]: olderGrid }));
        await upload();
        assertManifests({ ...current, [grid]: publishedEntry(grid, proRelease) });
    });

    await t.test('a competing Grid Pro publication preserves the pending Grid Lite update', async () => {
        const lite = 'Highcharts Grid Lite';
        const { version: gridVersion } = require('../gulptasks/grid/build-properties.json');
        const liteRelease = await prepareRelease(lite, 'grid-lite', gridVersion);
        const proRelease = await prepareRelease(grid, 'grid-pro', gridVersion);
        argv.product = 'Grid';
        await writeFile(`${directory}/${json}`, JSON.stringify({ [lite]: liteRelease, [grid]: proRelease }));

        // Pro wins its alias and both manifests just before the family JSON PUT.
        const winningPro = {
            ...proRelease,
            nr: '9.0.0',
            zipURL: 'https://code.highcharts.com/zips/Highcharts-Grid-Pro-9.0.0.zip',
            zipReleaseId: randomUUID()
        };
        beforePut = key => {
            assert.equal(key, json);
            beforePut = void 0;
            save('zips/Highcharts-Grid-Pro-latest.zip', 'archive', {
                releaseid: winningPro.zipReleaseId,
                sha512: winningPro.zipSha512
            });
            saveManifests({ ...currentJson(), [grid]: winningPro });
        };
        await upload();
        assertManifests({ ...origin, [lite]: publishedEntry(lite, liteRelease), [grid]: winningPro });
    });
});
