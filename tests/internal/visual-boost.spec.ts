import { test, expect, type Page } from '@playwright/test';
import type {} from '~ts/Dashboards/Plugins/HighchartsPlugin';
import type {} from '~ts/Extensions/BoostCanvas';
import type {} from '~ts/Series/Scatter/ScatterSeries';
import { captureVisualSVG } from '../visual/visual-capture';
import { setTestingOptions } from '../utils';

test.use({ launchOptions: { args: ['--disable-webgl'] } });

async function prepareBoostSample(page: Page): Promise<void> {
    // Visual setup saves the current timers and animation frame functions.
    await page.clock.install({ time: new Date('2024-01-01T00:00:00Z') });
    await page.clock.pauseAt(new Date('2024-01-01T00:00:01Z'));
    await page.setContent(
        '<div data-test-container><div id="container" ' +
        'style="width: 600px"></div></div>'
    );
    for (const script of [
        'code/highcharts.src.js',
        'code/highcharts-more.src.js',
        'code/modules/exporting.src.js',
        'code/modules/boost-canvas.src.js',
        'code/modules/boost.src.js',
        'test/visual-comparator.js',
        'tests/visual/visual-setup.js'
    ]) {
        await page.addScriptTag({ path: script });
    }
    await page.evaluate(() => window.HCVisualSetup.beforeSample());
    await setTestingOptions(page);
}

async function loadScatterSample(page: Page): Promise<void> {
    await page.addScriptTag({
        path: 'samples/highcharts/boost/scatter-colorbypoint/demo.js'
    });
}

function hasPendingRenders(page: Page): Promise<boolean> {
    return page.evaluate(() => {
        const chart = window.Highcharts.charts.findLast(Boolean);
        return !!chart && window.HCVisualSetup.hasPendingRenders(chart);
    });
}

async function startCapture(page: Page, attempts = 100) {
    const capturing = captureVisualSVG(page, attempts, 10);
    // Enter capture before releasing the paused animation-frame chunks.
    await page.evaluate(() => undefined);
    return { capturing };
}

test('capture waits for boost canvas drawing after chart load', async ({ page }) => {
    await prepareBoostSample(page);
    await loadScatterSample(page);
    expect(await page.evaluate(() =>
        window.Highcharts.charts[0].hasLoaded
    )).toBe(true);

    const { capturing } = await startCapture(page);
    await page.clock.runFor(1);
    await page.clock.runFor(200);
    const svg = await capturing;
    const hasDrawnPixels = await page.evaluate(async svg => {
        const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
        const image = new Image();
        image.src = doc.querySelector('image').getAttribute('xlink:href');
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(
            0, 0, canvas.width, canvas.height
        ).data;
        return pixels.some((value, i) => i % 4 === 3 && value > 0);
    }, svg);
    expect(hasDrawnPixels).toBe(true);
});

test('capture waits for overlapping boost redraws and export draws', async ({
    page
}) => {
    await prepareBoostSample(page);
    await page.evaluate(() => {
        window.Highcharts.chart('container', {
            series: [0, 1].map(offset => ({
                type: 'scatter',
                boostThreshold: 1,
                data: Array.from({ length: 10000 }, (_, i) => (
                    [i, i % 10 + offset]
                ))
            }))
        });
    });
    expect(await hasPendingRenders(page)).toBe(true);

    await page.evaluate(() => {
        const chart = window.Highcharts.charts[0];
        chart.renderer.forExport = true;
        chart.series.forEach(series => series.renderCanvas());
        chart.renderer.forExport = false;
    });
    expect(await hasPendingRenders(page)).toBe(true);

    await page.clock.runFor(16);
    await page.evaluate(() => {
        const chart = window.Highcharts.charts[0];
        chart.series.forEach(series => { series.isDirty = true; });
        chart.redraw();
    });
    const { capturing } = await startCapture(page);
    // The first draws finish at 48 ms; the redraws still have work pending.
    await page.clock.runFor(32);
    expect(await hasPendingRenders(page)).toBe(true);
    await page.clock.runFor(200);
    expect(await capturing).toContain('data:image/png;base64,');
    expect(await hasPendingRenders(page)).toBe(false);
});

test('series updates preserve pending draws until the new render finishes', async ({
    page
}) => {
    await prepareBoostSample(page);
    await loadScatterSample(page);
    await page.clock.runFor(16);
    await page.evaluate(() => {
        window.Highcharts.charts[0].series[0].update({ color: '#00ff00' });
    });

    let captured = false;
    const { capturing } = await startCapture(page);
    const result = capturing.then(svg => {
        captured = true;
        return svg;
    });
    // The old draw ends at 48 ms, but the update's draw ends at 64 ms.
    await page.clock.runFor(37);
    expect(await hasPendingRenders(page)).toBe(true);
    expect(captured).toBe(false);

    await page.clock.runFor(200);
    const svg = await result;
    expect(svg).toBe(await page.evaluate(() =>
        (window as any).VisualComparator.getSVG(window.Highcharts.charts[0])
    ));
    expect(await hasPendingRenders(page)).toBe(false);
});

test('synchronous and hidden boost series do not leave pending draws', async ({
    page
}) => {
    await prepareBoostSample(page);
    await page.evaluate(() => window.Highcharts.chart('container', {
        series: [{ type: 'scatter', boostThreshold: 1, data: [1, 2] }, {
            type: 'scatter', boostThreshold: 1, data: [3, 4], visible: false
        }]
    }));
    expect(await hasPendingRenders(page)).toBe(false);
    const { capturing } = await startCapture(page);
    await page.clock.runFor(1);
    expect(await capturing).toContain('data:image/png;base64,');
});

test('destroying a boosted series clears its pending draw', async ({ page }) => {
    await prepareBoostSample(page);
    await loadScatterSample(page);
    expect(await hasPendingRenders(page)).toBe(true);
    await page.evaluate(() => window.Highcharts.charts[0].series[0].remove());
    expect(await hasPendingRenders(page)).toBe(false);
});

test('stalled boost drawing times out and cleanup restores the renderer', async ({
    page
}) => {
    await prepareBoostSample(page);
    await loadScatterSample(page);
    // The third drawing frame is at 48 ms, after this readiness deadline.
    const { capturing: stalled } = await startCapture(page, 3);
    const timedOut = expect(stalled).rejects.toThrow(
        'Boost rendering failed to finish within 30ms.'
    );
    await page.clock.runFor(31);
    await timedOut;
    expect(await hasPendingRenders(page)).toBe(true);

    await page.evaluate(() => {
        window.HCVisualSetup.afterSample();
        window.HCVisualSetup.beforeSample();
        window.Highcharts.chart('container', { series: [] });
    });
    expect(await hasPendingRenders(page)).toBe(false);
    const { capturing } = await startCapture(page);
    await page.clock.runFor(100);
    expect(await capturing).toContain('<svg');
});

test('capture ignores a secondary chart still drawing', async ({ page }) => {
    await prepareBoostSample(page);
    await page.evaluate(() => {
        window.Highcharts.chart('container', {
            series: [{ type: 'line', name: 'Primary chart', data: [1, 2] }]
        });
        const secondary = document.createElement('div');
        document.body.appendChild(secondary);
        window.Highcharts.chart(secondary, {
            series: [{
                type: 'scatter',
                boostThreshold: 1,
                data: Array.from({ length: 10000 }, (_, i) => [i, i % 10])
            }]
        });
    });

    const { capturing } = await startCapture(page, 3);
    await page.clock.runFor(31);
    expect(await capturing).toContain('Primary chart');
    expect(await hasPendingRenders(page)).toBe(true);
});

test('dashboard capture waits for its boosted chart', async ({ page }) => {
    await prepareBoostSample(page);
    await page.addScriptTag({ path: 'code/dashboards/dashboards.src.js' });
    await page.evaluate(async () => {
        document.getElementById('container').innerHTML = '<div id="chart"></div>';
        await Dashboards.board('container', {
            components: [{
                type: 'Highcharts',
                renderTo: 'chart',
                chartOptions: {
                    series: [{
                        type: 'scatter',
                        boostThreshold: 1,
                        data: Array.from({ length: 10000 }, (_, i) => (
                            [i, i % 10]
                        ))
                    }]
                }
            }]
        }, true);
    });

    const { capturing: stalled } = await startCapture(page, 3);
    const timedOut = expect(stalled).rejects.toThrow(
        'Boost rendering failed to finish within 30ms.'
    );
    await page.clock.runFor(31);
    await timedOut;
    const { capturing } = await startCapture(page);
    await page.clock.runFor(200);
    expect(await capturing).toContain('data:image/png;base64,');
});

test('tracks WebGL drawing through its native events', async ({ playwright }) => {
    // Use a separate browser because this file forces the canvas fallback.
    const browser = await playwright.chromium.launch({ args: [
        '--enable-gpu',
        '--ignore-gpu-blocklist',
        '--enable-zero-copy',
        '--use-angle=gl',
        '--use-gl=angle',
        '--disable-software-rasterizer'
    ] });
    const page = await browser.newPage();
    try {
        await prepareBoostSample(page);
        // eslint-disable-next-line playwright/no-skipped-test
        test.skip(!await page.evaluate(() =>
            (window.Highcharts as any).hasWebGLSupport()
        ), 'WebGL is unavailable in this browser');
        await loadScatterSample(page);
        expect(await hasPendingRenders(page)).toBe(true);
        const { capturing } = await startCapture(page);
        await page.clock.runFor(200);
        expect(await capturing).toContain('data:image/png;base64,');
        expect(await hasPendingRenders(page)).toBe(false);
    } finally {
        await browser.close();
    }
});
