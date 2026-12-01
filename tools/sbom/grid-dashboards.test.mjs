/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { test } from 'node:test';
import gulp from 'gulp';
import zip from 'gulp-zip';
import { analyzeGridDashboards, analyzeGridDashboardsNpm, gridDashboardsEntryPaths } from './grid-dashboards.mjs';
import { inspectZip } from './zip-archive.mjs';

const name = '@highcharts/grid-lite';
const sha256 = value => createHash('sha256').update(value).digest('hex');

async function fixture(t, version) {
    const root = await mkdtemp(join(tmpdir(), 'grid-sbom-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const source = [
        ';// ./code/grid/es-modules/Grid/Core/Globals.js',
        'const globals = { name: "grid-lite.src.js" };',
        ';// ./code/grid/es-modules/masters/grid-lite.src.js',
        ''
    ].join('\n');
    const contents = new Map([
        ['grid-lite.js', `!/**\n * Highcharts Grid v${version}\n * @module grid/grid-lite\n */\nvoid 0;`],
        ['grid-lite.src.js', source],
        ['grid-lite.js.map', JSON.stringify({
            version: 3, sources: ['<anon>'],
            sourcesContent: [source.replace(/\.src\.js\b/gu, '.js')],
            mappings: 'AACA'
        })],
        ['es-modules/Grid/Core/Globals.js', 'export const globals = {};'],
        ['es-modules/Core/Utilities.js', 'export const util = {};']
    ]);
    const files = [...contents].map(([path, text]) => [path, sha256(text)]);
    const npm = {
        manifest: { name, version, main: 'grid-lite.js' },
        files,
        sha256: 'a'.repeat(64),
        entryText: new Map(gridDashboardsEntryPaths(name).map(path => [path, contents.get(path)]))
    };
    return async (changes = {}) => {
        const input = join(root, 'input');
        for (const [path, text] of [
            ...[...contents].map(([path, text]) => ['code/' + path, text]),
            ['examples/demo/index.html',
                `<script src="https://cdn.jsdelivr.net/npm/@highcharts/grid-lite/grid-lite.js"></script>
                <script src="../../code/grid-lite.js"></script>
                <script src="../../code/highcharts.js?debug"></script>
                <script data-label="x > y" src="../../code/grid%2Dlite.js?one=1&amp;two=2"></script>
                <script src=" /grid-lite.js "></script>
                <textarea><script src="ignored.js"></script></textarea>
                <!-- <script src="ignored.js"></script> -->`],
            ...Object.entries(changes)
        ]) {
            const file = join(input, path);
            await mkdir(dirname(file), { recursive: true });
            await writeFile(file, text);
        }
        await pipeline(gulp.src('**', { cwd: input, base: input }), zip('grid.zip'), gulp.dest(root));
        return analyzeGridDashboards({ name, version, npm, zipPath: join(root, 'grid.zip') });
    };
}

test('attributes matched Grid source and records shipped example scripts', async t => {
    const analyze = await fixture(t, '3.2.1');
    const report = await analyze({ 'code/zip-only.js': 'void 0;' });
    assert.equal(report.zip.npmComparison.matchingCodeFiles, 5);
    assert.deepEqual(report.zip.npmComparison.zipOnlyCode, ['code/zip-only.js']);
    assert.deepEqual(report.npmDetails.bundles, [{
        path: 'grid-lite.src.js',
        minifiedSourceMap: 'grid-lite.js.map',
        modules: ['es-modules/Grid/Core/Globals.js']
    }]);
    assert.deepEqual(report.zip.bundles, [{
        path: 'code/grid-lite.src.js',
        minifiedSourceMap: 'code/grid-lite.js.map',
        modules: ['code/es-modules/Grid/Core/Globals.js']
    }]);
    assert.deepEqual(report.zip.exampleScripts.map(script => script.status),
        ['external', 'shipped', 'outside-archive', 'shipped', 'outside-archive']);
    assert.equal(report.zip.exampleScripts[3].reference, '../../code/grid%2Dlite.js?one=1&two=2');
    const grid = report.zip.components.find(component => component['bom-ref'] === 'highsoft-source:Grid');
    assert.deepEqual(grid.evidence.occurrences, [
        { location: 'code/es-modules/Grid/Core/Globals.js' },
        { location: 'code/grid-lite.src.js' }
    ]);
});

test('does not reuse npm evidence for an unmatched ZIP member', async t => {
    const analyze = await fixture(t, '3.2.1');
    const { zip } = await analyze({ 'code/grid-lite.src.js': 'changed source bytes' });
    assert.deepEqual(zip.npmComparison.changedCode, ['code/grid-lite.src.js']);
    assert.deepEqual(zip.bundles, []);
    assert(zip.components.every(component => component.evidence.occurrences
        .every(occurrence => occurrence.location !== 'code/grid-lite.src.js')));
});

test('rejects a changed main entry and an archive that differs from the pinned release', async t => {
    const analyze = await fixture(t, '3.2.1');
    await assert.rejects(analyze({ 'code/grid-lite.js': 'different entry' }), /ZIP entry differs from npm/u);
    const analyzePinned = await fixture(t, '3.2.0');
    await assert.rejects(analyzePinned(), /Published ZIP SHA-256 mismatch/u);
});

test('recognizes older Dashboards release banners and checks any module tag', () => {
    const name = '@highcharts/dashboards';
    const version = '3.2.0';
    const entry = 'dashboards.js';
    const entryText = new Map();
    const npm = {
        manifest: { name, version, main: entry },
        files: [[entry, 'a'.repeat(64)]],
        entryText
    };
    const analyze = (tag = '', bannerVersion = version) => {
        entryText.set(entry, `/**\n * Highcharts Dashboards v${bannerVersion}\n${tag} */\nvoid 0;`);
        return analyzeGridDashboardsNpm({ name, version, npm });
    };
    assert.deepEqual(analyze().bundles, []);
    assert.deepEqual(analyze(' * @module dashboards/dashboards\n').bundles, []);
    assert.throws(() => analyze(' * @module grid/grid-lite\n'), /release banner module/u);
    assert.throws(() => analyze('', '3.2.1'), /release banner version/u);
});

test('checks ZIP paths even for members excluded from hashing', async t => {
    const root = await mkdtemp(join(tmpdir(), 'sbom-zip-paths-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await writeFile(join(root, 'one.js'), 'first');
    await writeFile(join(root, 'two.js'), 'second');
    await pipeline(gulp.src('*.js', { cwd: root, base: root }), zip('fixture.zip'), gulp.dest(root));
    const file = join(root, 'fixture.zip');
    const original = await readFile(file);
    for (const [name, error] of [
        ['../a.b', /invalid relative path/u],
        ['two.js', /Duplicate ZIP entry/u]
    ]) {
        const bytes = Buffer.from(original);
        // Adjust the name in both ZIP headers without changing record offsets.
        for (let offset = bytes.indexOf('one.js'); offset !== -1; offset = bytes.indexOf('one.js', offset + 6)) {
            bytes.write(name, offset);
        }
        await writeFile(file, bytes);
        await assert.rejects(inspectZip(file, { include: () => false }), error);
    }
});
