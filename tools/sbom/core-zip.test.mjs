/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { test } from 'node:test';
import gulp from 'gulp';
import zip from 'gulp-zip';
import { readZip } from './core-zip.mjs';

const require = createRequire(import.meta.url);

test('records embedded PDF occurrences only for members with matching bytes', async t => {
    const root = await mkdtemp(join(tmpdir(), 'sbom-zip-'));
    t.after(() => rm(root, { recursive: true, force: true }));

    const vendorDir = join(root, 'code', 'lib');
    await mkdir(vendorDir, { recursive: true });
    await writeFile(join(root, 'code', 'highcharts.js'),
        '!/**\n * Highcharts JS v13.1.1-modified (2026-09-20)\n */');
    async function inventory() {
        await pipeline(
            gulp.src('code/**', { cwd: root, base: root }),
            zip('core.zip'),
            gulp.dest(root)
        );
        return readZip(join(root, 'core.zip'));
    }

    function locations(result, component) {
        return result.components.find(c => c.name === component)
            .evidence.occurrences.map(({ location }) => location).sort();
    }

    const unmatched = await inventory();
    assert.deepEqual(unmatched.components, []);
    assert.deepEqual(unmatched.dependencies, []);

    for (const [name, packageName] of [['jspdf', 'jspdf'], ['svg2pdf', 'svg2pdf.js']]) {
        const dist = dirname(require.resolve(packageName));
        await copyFile(join(dist, `${name}.umd.js`), join(vendorDir, `${name}.src.js`));
        await copyFile(join(dist, `${name}.umd.min.js`), join(vendorDir, `${name}.js`));
    }

    const verified = await inventory();
    const archive = await readFile(join(root, 'core.zip'));
    assert.equal(verified.sha256, createHash('sha256').update(archive).digest('hex'));
    const entry = await readFile(join(root, 'code', 'highcharts.js'));
    assert.equal(verified.entrySha256, createHash('sha256').update(entry).digest('hex'));
    assert.equal(verified.version, '13.1.1-modified');
    assert.equal(verified.components.length, 11);
    assert.equal(verified.components.find(c => c.name === 'fflate').version, '0.8.1');
    assert.deepEqual(locations(verified, 'fflate'), ['code/lib/jspdf.js', 'code/lib/jspdf.src.js']);
    assert.deepEqual(locations(verified, 'tslib'), ['code/lib/svg2pdf.js', 'code/lib/svg2pdf.src.js']);
    const leaves = verified.dependencies.filter(({ dependsOn }) => dependsOn.length === 0);
    assert.deepEqual(leaves.map(({ ref }) => ref).sort(), [
        'pkg:npm/cssesc@3.0.0',
        'pkg:npm/fflate@0.8.1',
        'pkg:npm/font-family-papandreou@0.2.0-patch1',
        'pkg:npm/iobuffer@5.4.0',
        'pkg:npm/pako@2.1.0',
        'pkg:npm/specificity@0.4.1',
        'pkg:npm/svgpath@2.5.0',
        'pkg:npm/tslib@2.4.0'
    ]);

    await writeFile(join(vendorDir, 'jspdf.js'), 'changed vendor bytes');
    const partial = await inventory();
    assert.deepEqual(locations(partial, 'fflate'), ['code/lib/jspdf.src.js']);
    assert.deepEqual(locations(partial, 'tslib'), locations(verified, 'tslib'));
    assert.match(partial.notes.join('\n'),
        /code\/lib\/jspdf\.js SHA-256 differs.*Expected [a-f0-9]{64}, observed [a-f0-9]{64}/u);
});
