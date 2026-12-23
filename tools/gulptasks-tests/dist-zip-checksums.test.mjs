import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdtemp, mkdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const { version } = require('../gulptasks/dashboards/build-properties.json');
const runFile = promisify(execFile);

function runTask(cwd, product, task, ...args) {
    const productArgs = product === void 0 ? [] : ['--product', product];
    return runFile(process.execPath, [
        '--require', join(cwd, 'offline.cjs'),
        require.resolve('gulp-cli/bin/gulp.js'),
        '--gulpfile', require.resolve('../../gulpfile.ts'),
        '--cwd', cwd, task, ...productArgs, ...args
    ]);
}

function disableFetch(root) {
    return writeFile(join(root, 'offline.cjs'), `
        global.fetch = async url => {
            process.exitCode = 1;
            throw new Error('Unexpected network request: ' + url);
        };
    `);
}

test('standalone distribution tasks reject an unknown product family', async t => {
    const root = await mkdtemp(join(tmpdir(), 'highcharts-unknown-product-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await disableFetch(root);

    for (const [task, ...args] of [
        ['dist-compress'],
        ['dist-productsjs'],
        ['dist-upload-code', '--dryrun']
    ]) {
        await assert.rejects(
            runTask(root, 'grid', task, ...args),
            /The specified product 'grid' is not valid\./u,
            task
        );
    }
});

test('publishes release ZIP checksums and records them in products.json', async t => {
    const root = await mkdtemp(join(tmpdir(), 'highcharts-zip-checksums-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const runDashboardsTask = runTask.bind(null, root, 'Dashboards');

    const dist = join(root, 'build', 'dist');
    const code = join(dist, 'dashboards', 'code');
    const script = join(code, 'dashboards.js');
    const dashboards = 'Highcharts Dashboards';
    await disableFetch(root);
    await mkdir(code, { recursive: true });
    await writeFile(script, 'console.log("Dashboards");\n');

    const productsPath = join(dist, 'products.json');
    await writeFile(productsPath, JSON.stringify({ Highcharts: { nr: 'stale' } }));
    await runDashboardsTask('dist-compress');
    await runDashboardsTask('dist-productsjs');

    const versioned = `Highcharts-Dashboards-${version}.zip`;
    const latest = 'Highcharts-Dashboards-latest.zip';
    const zip = await readFile(join(dist, versioned));
    const digest = createHash('sha512').update(zip).digest('hex');
    assert.equal(
        await readFile(join(dist, `${versioned}.sha512`), 'utf8'),
        `${digest}  ${versioned}\n`
    );

    const products = JSON.parse(await readFile(productsPath, 'utf8'));
    const release = products[dashboards];
    assert.equal(release.nr, version);
    assert.match(release.date, /^\d{4}-\d{2}-\d{2}$/u);
    assert.equal(release.zipURL, `https://code.highcharts.com/zips/${versioned}`);
    assert.equal(release.zipSha512, digest);
    assert.deepEqual(Object.keys(products), [dashboards]);

    const legacyPrefix = 'var products = ';
    const legacyText = await readFile(join(dist, 'products.js'), 'utf8');
    assert.ok(legacyText.startsWith(legacyPrefix));
    assert.deepEqual(JSON.parse(legacyText.slice(legacyPrefix.length)), {
        [dashboards]: { date: release.date, nr: version }
    });

    async function verifyPublishedZip(bucket, name) {
        const path = join(root, 'tmp', 's3', bucket, 'zips', name);
        assert.deepEqual(await readFile(path), zip);
        assert.equal(
            await readFile(`${path}.sha512`, 'utf8'),
            `${digest}  ${name}\n`
        );
    }

    // Exercise the dry-run writer with non-ASCII metadata.
    release.label = 'Versión estable — 高级';
    await writeFile(productsPath, JSON.stringify(products));
    await runDashboardsTask('dist-upload-code', '--dryrun', '--bucket', 'release');
    await verifyPublishedZip('release', versioned);
    await verifyPublishedZip('release', latest);
    const versionedScript = join(root, 'tmp', 's3', 'release', 'dashboards', version, 'dashboards.js');
    assert.deepEqual(gunzipSync(await readFile(versionedScript)), await readFile(script));
    assert.deepEqual(
        JSON.parse(await readFile(join(root, 'tmp', 's3', 'release', 'products.json'), 'utf8')),
        products
    );

    function uploadHotfix() {
        return runDashboardsTask('dist-upload-code', '--dryrun', '--bucket', 'hotfix', '--skip-root');
    }
    await uploadHotfix();

    // Rebuilding the same release after its source timestamps change allows
    // the existing versioned ZIP to be reused.
    const touched = new Date('2001-02-03T04:05:06Z');
    await utimes(script, touched, touched);
    await utimes(code, touched, touched);
    await runDashboardsTask('dist-compress');
    assert.ok((await readFile(join(dist, versioned))).equals(zip), 'Rebuilding preserves the ZIP bytes');
    assert.equal(
        await readFile(join(dist, `${versioned}.sha512`), 'utf8'),
        `${digest}  ${versioned}\n`
    );
    await uploadHotfix();
    await verifyPublishedZip('hotfix', versioned);
    const latestPath = join(root, 'tmp', 's3', 'hotfix', 'zips', latest);
    await assert.rejects(readFile(latestPath), { code: 'ENOENT' });
    await assert.rejects(readFile(`${latestPath}.sha512`), { code: 'ENOENT' });

    await runDashboardsTask('dist-productsjs', '--skip-dist-compress');
    const productsWithoutCompression = JSON.parse(await readFile(productsPath, 'utf8'));
    assert.equal(Object.hasOwn(productsWithoutCompression[dashboards], 'zipSha512'), false);
    assert.deepEqual(Object.keys(productsWithoutCompression), [dashboards]);
    await assert.rejects(
        runDashboardsTask('dist-upload-code', '--dryrun', '--bucket', 'stale-manifest'),
        /products\.json does not match/u
    );
    await assert.rejects(
        readFile(join(root, 'tmp', 's3', 'stale-manifest', 'products.json')),
        { code: 'ENOENT' }
    );

    const changed = Buffer.from('changed archive');
    await writeFile(join(dist, versioned), changed);
    await assert.rejects(
        runDashboardsTask('dist-upload-code', '--dryrun', '--skip-root'),
        /Checksum mismatch/u
    );

    const changedDigest = createHash('sha512').update(changed).digest('hex');
    await writeFile(join(dist, `${versioned}.sha512`), `${changedDigest}  ${versioned}\n`);
    await assert.rejects(uploadHotfix(), /already exists with different bytes/u);
    await verifyPublishedZip('hotfix', versioned);

    await rm(join(dist, `${versioned}.sha512`));
    await assert.rejects(
        runDashboardsTask('dist-upload-code', '--dryrun', '--skip-root'),
        /\.zip\.sha512/u
    );
});

test('root dry runs merge the mirror and reject invalid manifest state before uploading', async t => {
    const root = await mkdtemp(join(tmpdir(), 'highcharts-release-mirror-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await disableFetch(root);

    const dist = join(root, 'build', 'dist');
    const release = join(root, 'tmp', 's3', 'release');
    const { version: gridVersion } = require('../gulptasks/grid/build-properties.json');
    const published = {};
    for (const [family, product, directory, nr] of [
        ['Dashboards', 'Highcharts Dashboards', 'dashboards', version],
        ['Grid', 'Highcharts Grid Lite', 'grid-lite', gridVersion]
    ]) {
        const name = product.replaceAll(' ', '-') + '-' + nr + '.zip';
        const content = Buffer.from(product);
        const digest = createHash('sha512').update(content).digest('hex');
        const entry = { nr, date: '2026-01-01', zipSha512: digest, zipURL: 'https://code.highcharts.com/zips/' + name };
        published[product] = entry;
        await mkdir(join(dist, directory, 'js-gzip'), { recursive: true });
        await writeFile(join(dist, name), content);
        await writeFile(join(dist, name + '.sha512'), `${digest}  ${name}\n`);
        await writeFile(join(dist, 'products.json'), JSON.stringify({ [product]: entry }));
        await runTask(root, family, 'dist-upload-code', '--products', product, '--dryrun', '--bucket', 'release');
    }
    assert.deepEqual(JSON.parse(await readFile(join(release, 'products.json'), 'utf8')), published);
    const legacy = JSON.parse((await readFile(join(release, 'products.js'), 'utf8')).slice('var products = '.length));
    for (const [name, { nr, date }] of Object.entries(published)) {
        assert.deepEqual(legacy[name], { nr, date });
    }

    for (const [bucket, filename, content, error] of [
        ['legacy-only', 'products.js', 'var products = {};', /no products\.json/u],
        ['invalid', 'products.json', '[]', /Invalid products\.json/u]
    ]) {
        const mirror = join(root, 'tmp', 's3', bucket);
        await mkdir(mirror, { recursive: true });
        await writeFile(join(mirror, filename), content);
        await assert.rejects(
            runTask(root, 'Grid', 'dist-upload-code', '--products', 'grid-lite', '--dryrun', '--bucket', bucket),
            error
        );
        assert.equal(await readFile(join(mirror, filename), 'utf8'), content);
        await assert.rejects(access(join(mirror, 'zips')), { code: 'ENOENT' });
    }
});

test('requires every ZIP checksum before replacing either product manifest', async t => {
    const root = await mkdtemp(join(tmpdir(), 'highcharts-missing-zip-checksum-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await disableFetch(root);
    const dist = join(root, 'build', 'dist');
    await mkdir(dist, { recursive: true });
    const { version: gridVersion } = require('../gulptasks/grid/build-properties.json');
    const lite = `Highcharts-Grid-Lite-${gridVersion}.zip`;
    await writeFile(join(dist, lite + '.sha512'), `${'0'.repeat(128)}  ${lite}\n`);
    const json = join(dist, 'products.json');
    const js = join(dist, 'products.js');
    await writeFile(json, '{}');
    await writeFile(js, 'var products = {};');

    await assert.rejects(
        runTask(root, 'Grid', 'dist-productsjs'),
        /Missing ZIP checksum .*Highcharts-Grid-Pro-.*\.zip\.sha512.*gulp dist-compress --product Grid/u
    );
    assert.equal(await readFile(json, 'utf8'), '{}');
    assert.equal(await readFile(js, 'utf8'), 'var products = {};');

    await runTask(root, 'Grid', 'dist-productsjs', '--skip-dist-compress');
    const products = JSON.parse(await readFile(json, 'utf8'));
    for (const name of ['Highcharts Grid Lite', 'Highcharts Grid Pro']) {
        assert.equal(Object.hasOwn(products[name], 'zipSha512'), false);
    }
});

test('validates all product ZIPs before publishing any objects', async t => {
    const root = await mkdtemp(join(tmpdir(), 'highcharts-grid-zip-checksums-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const runGridTask = runTask.bind(null, root, 'Grid');
    const { version: gridVersion } = require('../gulptasks/grid/build-properties.json');
    const dist = join(root, 'build', 'dist');
    await disableFetch(root);

    for (const product of ['grid-lite', 'grid-pro']) {
        const code = join(dist, product, 'code');
        await mkdir(code, { recursive: true });
        await writeFile(join(code, `${product}.js`), 'console.log("Grid");\n');
    }
    await runGridTask('dist-compress');
    await runGridTask('dist-productsjs');
    const manifest = JSON.parse(await readFile(join(dist, 'products.json'), 'utf8'));
    assert.deepEqual(Object.keys(manifest).sort(), ['Highcharts Grid Lite', 'Highcharts Grid Pro']);
    await runGridTask('dist-upload-code', '--products', 'grid-pro', '--dryrun', '--bucket', 'pro-only');
    const preview = join(root, 'tmp', 's3', 'pro-only');
    const pro = 'Highcharts Grid Pro';
    assert.deepEqual(JSON.parse(await readFile(join(preview, 'products.json'), 'utf8')), {
        [pro]: manifest[pro]
    });
    const script = await readFile(join(preview, 'products.js'), 'utf8');
    assert.deepEqual(JSON.parse(script.replace(/^var products = /u, '')), {
        [pro]: { date: manifest[pro].date, nr: gridVersion }
    });

    await writeFile(join(dist, `Highcharts-Grid-Pro-${gridVersion}.zip`), 'changed archive');

    await assert.rejects(
        runGridTask('dist-upload-code', '--dryrun', '--bucket', 'grid-release'),
        /Checksum mismatch for .*Highcharts-Grid-Pro/u
    );
    const bucket = join(root, 'tmp', 's3', 'grid-release');
    const zipPath = join(bucket, 'zips', `Highcharts-Grid-Lite-${gridVersion}.zip`);
    await assert.rejects(access(zipPath), { code: 'ENOENT' });
    await assert.rejects(access(bucket), { code: 'ENOENT' });
});

test('defaults to every configured Highcharts product and publishes suffixed ZIPs with checksums', async t => {
    const root = await mkdtemp(join(tmpdir(), 'highcharts-family-zip-checksums-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const runHighchartsTask = runTask.bind(null, root, void 0);
    const dist = join(root, 'build', 'dist');
    const additionalProduct = 'Highcharts Test Product';
    const products = {
        Highcharts: 'highcharts',
        'Highcharts Stock': 'highstock',
        'Highcharts Maps': 'highmaps',
        'Highcharts Gantt': 'gantt',
        [additionalProduct]: 'test-product'
    };
    const release = '13.1.1-rc.2';
    const icon = await readFile(new URL('../../samples/graphics/search.png', import.meta.url));
    const propertiesPath = require.resolve('../../build-properties.json');
    await disableFetch(root);
    await writeFile(
        join(root, 'offline.cjs'),
        `const properties = require(${JSON.stringify(propertiesPath)});
        properties.version = ${JSON.stringify(release)};
        properties.date = '2026-09-20';
        process.env.TZ = 'America/Los_Angeles';
        properties.products[${JSON.stringify(additionalProduct)}] = {
            cdnpath: '/test-product',
            distpath: '/test-product'
        };\n`,
        { flag: 'a' }
    );
    for (const directory of Object.values(products)) {
        const code = join(dist, directory, 'code');
        await mkdir(code, { recursive: true });
        await writeFile(join(code, 'index.js'), `console.log("${directory}");\n`);
        const graphics = join(dist, directory, 'graphics');
        await mkdir(graphics, { recursive: true });
        await writeFile(join(graphics, 'search.png'), icon);
    }
    await runHighchartsTask('dist-compress');
    await runHighchartsTask('dist-productsjs');
    await runHighchartsTask('dist-upload-code', '--dryrun', '--bucket', 'release');

    const published = join(root, 'tmp', 's3', 'release');
    const manifest = JSON.parse(await readFile(join(published, 'products.json'), 'utf8'));
    assert.deepEqual(Object.keys(manifest).sort(), Object.keys(products).sort());
    for (const product of Object.keys(products)) {
        const prefix = product.replaceAll(' ', '-');
        const name = `${prefix}-${release}.zip`;
        const archive = join(dist, name);
        const zip = await readFile(archive);
        // The first ZIP local header stores the DOS date at byte 12.
        assert.equal(zip.readUInt16LE(12), ((2026 - 1980) << 9) | (9 << 5) | 20);
        // Git Bash can put GNU tar, which cannot extract ZIPs, first on PATH.
        const [command, flag] = process.platform === 'win32' ?
            [join(process.env.SystemRoot, 'System32', 'tar.exe'), '-xOf'] :
            ['unzip', '-p'];
        const { stdout } = await runFile(command, [flag, archive, 'graphics/search.png'], { encoding: 'buffer' });
        assert.deepEqual(stdout, icon);
        const digest = createHash('sha512').update(zip).digest('hex');
        assert.equal(manifest[product].nr, '13.1.1');
        assert.equal(manifest[product].zipURL, `https://code.highcharts.com/zips/${name}`);
        assert.equal(manifest[product].zipSha512, digest);
        for (const alias of [name, `${prefix}-latest.zip`]) {
            assert.deepEqual(await readFile(join(published, 'zips', alias)), zip);
            assert.equal(
                await readFile(join(published, 'zips', alias + '.sha512'), 'utf8'),
                `${digest}  ${alias}\n`
            );
        }
    }
});
