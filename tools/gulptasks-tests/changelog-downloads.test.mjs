import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { generateHTML } from '../../changelog/generate-html.js';

const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');

test('changelog release headings link to the published ZIPs', async t => {
    const generator = fileURLToPath(new URL('../../changelog/generate-html.js', import.meta.url));
    const directory = await mkdtemp(join(dirname(generator), '.test-'));
    t.after(() => rm(directory, { recursive: true, force: true }));

    const argv = process.argv;
    let outputFile;
    try {
        process.argv = [process.execPath, generator, join(basename(directory), 'changelog')];
        ({ outputFile } = await generateHTML());
    } finally {
        process.argv = argv;
    }
    const { document } = new JSDOM(await readFile(outputFile, 'utf8')).window;
    function checkDownloads(id, archives, labels) {
        const heading = document.getElementById(id)?.closest('h3');
        assert.ok(heading, id);
        const links = [...heading.querySelectorAll('.download-link a')];
        assert.deepEqual(links.map(link => link.href), archives.map(path => 'https://code.highcharts.com/' + path));
        if (labels) {
            assert.deepEqual(links.map(link => link.textContent.trim()), labels);
        }
    }

    checkDownloads('highcharts-dashboards-v3.6.0', ['dashboards/zips/Highcharts-Dashboards-3.6.0.zip']);
    checkDownloads('highcharts-dashboards-v4.0.0', ['zips/Highcharts-Dashboards-4.0.0.zip']);
    checkDownloads('highcharts-grid-v1.4.0', ['zips/Highcharts-Grid-Lite-1.4.0.zip'], ['Lite']);
    checkDownloads('highcharts-grid-v2.0.0', [
        'zips/Highcharts-Grid-Lite-2.0.0.zip', 'zips/Highcharts-Grid-Pro-2.0.0.zip'
    ], ['Lite', 'Pro']);
    checkDownloads('highcharts-stock-v8.0.0', ['zips/Highstock-8.0.0.zip']);
    checkDownloads('highcharts-stock-v8.1.0', ['zips/Highcharts-Stock-8.1.0.zip']);
});
