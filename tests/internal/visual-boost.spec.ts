import { test, expect, type JSHandle, type Page } from '@playwright/test';
import type Chart from '~ts/Core/Chart/Chart';
import type Series from '~ts/Core/Series/Series';
import type { addEvent } from '~ts/Shared/Utilities';
import type {} from '~ts/Dashboards/Plugins/HighchartsPlugin';
import type {} from '~ts/Extensions/BoostCanvas';
import type {} from '~ts/Series/Scatter/ScatterSeries';
import { captureVisualSVG } from '../visual/visual-capture';
import { setTestingOptions } from '../utils';

type BoostHighcharts = {
    chart: typeof Chart.chart;
    charts: (Chart | undefined)[];
    Series: typeof Series;
    addEvent: typeof addEvent;
};

test.use({ launchOptions: { args: ['--disable-webgl'] } });

type FrameGate = JSHandle<{
    H: BoostHighcharts;
    renderCanvas: unknown;
    paused: boolean;
    resume(): void;
}>;

async function prepareBoostSample(page: Page): Promise<FrameGate> {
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
        'test/visual-comparator.js'
    ]) {
        await page.addScriptTag({ path: script });
    }
    // Hold the frames scheduled by a particular draw, not the capture timers.
    const gate = await page.evaluateHandle(() => {
        const H = window.Highcharts as BoostHighcharts;
        const requestFrame = window.requestAnimationFrame.bind(window);
        const held: FrameRequestCallback[] = [];
        const gate = {
            H,
            renderCanvas: Reflect.get(H.Series.prototype, 'renderCanvas'),
            paused: true,
            resume() {
                gate.paused = false;
                held.splice(0).forEach(callback => requestFrame(callback));
            }
        };
        window.requestAnimationFrame = callback =>
            gate.paused ? -held.push(callback) : requestFrame(callback);
        return gate;
    });
    await page.addScriptTag({ path: 'tests/visual/visual-setup.js' });
    await page.evaluate(() => window.HCVisualSetup.beforeSample());
    await setTestingOptions(page);
    return gate;
}

async function loadScatterSample(
    gate: FrameGate,
    seriesCount = 1
): Promise<void> {
    await gate.evaluate(({ H }, count) => {
        H.chart('container', {
            series: Array.from({ length: count }, (_, offset) => ({
                type: 'scatter' as const,
                boostThreshold: 1,
                data: Array.from({ length: 10000 }, (_, i) => (
                    [i, i % 10 + offset]
                ))
            }))
        });
    }, seriesCount);
}

function hasPendingRenders(gate: FrameGate): Promise<boolean> {
    return gate.evaluate(({ H }) => {
        const chart = H.charts.findLast(Boolean);
        return !!chart && window.HCVisualSetup.hasPendingRenders(chart);
    });
}

test('capture waits for boost canvas drawing after chart load', async ({ page }) => {
    const gate = await prepareBoostSample(page);
    await loadScatterSample(gate);
    expect(await gate.evaluate(({ H }) =>
        H.charts[0].hasLoaded
    )).toBe(true);
    expect(await hasPendingRenders(gate)).toBe(true);

    // The load budget can expire while canvas drawing is still allowed.
    const capturing = captureVisualSVG(page, 1, 10);
    await gate.evaluate(gate => gate.resume());
    const hasDrawnPixels = await page.evaluate(async svg => {
        const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
        const image = new Image();
        image.src = doc.querySelector('.highcharts-boost-canvas')
            .getAttribute('xlink:href');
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
    }, await capturing);
    expect(hasDrawnPixels).toBe(true);
});

for (const action of ['redraw', 'update']) {
    test(`capture waits for overlapping draws after ${action}`, async ({ page }) => {
        const gate = await prepareBoostSample(page);
        await loadScatterSample(gate, 2);
        expect(await hasPendingRenders(gate)).toBe(true);

        // Keep the replacement frames held while the original draws finish.
        await page.evaluate(({ gate, action }) => {
            const chart = gate.H.charts[0];
            const done = Promise.withResolvers<void>();
            let remaining = chart.series.length;
            const unbind = gate.H.addEvent(
                gate.H.Series, 'renderedCanvas', () => {
                    if (!--remaining) {
                        unbind();
                        done.resolve();
                    }
                }
            );
            gate.resume();
            gate.paused = true;
            if (action === 'update') {
                chart.series[0].update({ color: '#00ff00' });
            } else {
                chart.series.forEach(series => { series.isDirty = true; });
                chart.redraw();
            }
            gate.paused = false;
            return done.promise;
        }, { gate, action });
        expect(await hasPendingRenders(gate)).toBe(true);
        await expect(captureVisualSVG(page, 100, 10, 3)).rejects.toThrow(
            'Boost rendering failed to finish within 30ms.'
        );
        await gate.evaluate(gate => gate.resume());
        expect(await captureVisualSVG(page)).toContain('data:image/png;base64,');
        expect(await hasPendingRenders(gate)).toBe(false);
    });
}

test('synchronous and hidden boost series do not leave pending draws', async ({
    page
}) => {
    const gate = await prepareBoostSample(page);
    await gate.evaluate(({ H }) => H.chart('container', {
        series: [{ type: 'scatter', boostThreshold: 1, data: [1, 2] }, {
            type: 'scatter', boostThreshold: 1, data: [3, 4], visible: false
        }]
    }));
    expect(await hasPendingRenders(gate)).toBe(false);
    expect(await captureVisualSVG(page)).toContain('data:image/png;base64,');
});

test('capture ignores pending draws of removed series', async ({ page }) => {
    const gate = await prepareBoostSample(page);
    await loadScatterSample(gate);
    expect(await hasPendingRenders(gate)).toBe(true);
    await gate.evaluate(({ H }) => H.charts[0].series[0].remove());
    expect(await hasPendingRenders(gate)).toBe(false);
});

test('stalled boost drawing times out and cleanup restores the renderer', async ({
    page
}) => {
    const gate = await prepareBoostSample(page);
    await loadScatterSample(gate);
    await expect(captureVisualSVG(page, 100, 10, 3)).rejects.toThrow(
        'Boost rendering failed to finish within 30ms.'
    );
    expect(await hasPendingRenders(gate)).toBe(true);
    expect(await gate.evaluate(gate => {
        window.HCVisualSetup.afterSample();
        return gate.H.Series.prototype.renderCanvas === gate.renderCanvas;
    })).toBe(true);
    await gate.evaluate(({ H }) => {
        window.HCVisualSetup.beforeSample();
        H.chart('container', { series: [] });
    });
    expect(await hasPendingRenders(gate)).toBe(false);
    expect(await captureVisualSVG(page)).toContain('<svg');
});

test('capture ignores a secondary chart still drawing', async ({ page }) => {
    const gate = await prepareBoostSample(page);
    await gate.evaluate(({ H }) => {
        H.chart('container', {
            series: [{ type: 'line', name: 'Primary chart', data: [1, 2] }]
        });
        const secondary = document.createElement('div');
        document.body.appendChild(secondary);
        H.chart(secondary, {
            series: [{
                type: 'scatter',
                boostThreshold: 1,
                data: Array.from({ length: 10000 }, (_, i) => [i, i % 10])
            }]
        });
    });
    expect(await captureVisualSVG(page)).toContain('Primary chart');
    expect(await hasPendingRenders(gate)).toBe(true);
});

for (const boostFirst of [true, false]) {
    test(`dashboard waits for load before draws (boost first: ${boostFirst})`, async ({
        page
    }) => {
        const gate = await prepareBoostSample(page);
        await page.addScriptTag({ path: 'code/dashboards/dashboards.src.js' });
        const marker = Promise.withResolvers<void>();
        await page.route('**/delayed-marker.svg', async route => {
            await marker.promise;
            await route.fulfill({
                contentType: 'image/svg+xml',
                body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'
            });
        });
        await page.evaluate(async boostFirst => {
            document.getElementById('container').innerHTML =
                '<div id="boost"></div><div id="marker"></div>';
            const components = [{
                type: 'Highcharts' as const,
                renderTo: 'boost',
                chartOptions: {
                    series: [{
                        type: 'scatter' as const,
                        boostThreshold: 1,
                        data: Array.from({ length: 10000 }, (_, i) => (
                            [i, i % 10]
                        ))
                    }]
                }
            }, {
                type: 'Highcharts' as const,
                renderTo: 'marker',
                chartOptions: {
                    series: [{
                        type: 'line' as const,
                        data: [1],
                        marker: {
                            symbol: 'url(http://localhost/delayed-marker.svg)'
                        }
                    }]
                }
            }];
            await Dashboards.board('container', {
                components: boostFirst ? components : components.reverse()
            }, true);
        }, boostFirst);

        try {
            await expect(captureVisualSVG(page, 3, 10, 5)).rejects.toThrow(
                'Chart or data failed to load within 30ms.'
            );
        } finally {
            marker.resolve();
        }
        await expect(captureVisualSVG(page, 100, 10, 3)).rejects.toThrow(
            'Boost rendering failed to finish within 30ms.'
        );
        await gate.evaluate(gate => gate.resume());
        expect(await captureVisualSVG(page)).toContain('data:image/png;base64,');
    });
}
