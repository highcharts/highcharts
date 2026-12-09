import type { Page } from '@playwright/test';

import { test, expect, createChart } from '~/fixtures.ts';

import {
    captureChart,
    createGPUChart,
    inkAt,
    inkBounds,
    requireWebGPU
} from './utils.ts';

/* *
 *
 *  Constants
 *
 * */

const CSS = '#container { width: 600px; height: 400px; }';

/** Few enough points that every marker is its own blob. */
const data = [10, 40, 20, 50, 30, 60, 25, 45];

/** Antialiasing differs between the two renderers; placement must not. */
const TOLERANCE = 3;

/* *
 *
 *  Functions
 *
 * */

function options(
    type: 'gpuline'|'line',
    inverted = false,
    markers = false
): Partial<Highcharts.Options> {
    return {
        chart: { animation: false, inverted },
        legend: { enabled: false },
        title: { text: void 0 },
        xAxis: { visible: false },
        yAxis: { visible: false },
        series: [{
            type,
            lineWidth: 2,
            color: '#000000',
            marker: markers ?
                { enabled: true, radius: 6, symbol: 'square' } :
                { enabled: false },
            // The GPU series reads typed-array columns; the SVG one
            // takes them too, so one shape serves both.
            dataTable: {
                columns: {
                    x: data.map((_, i): number => i),
                    y: data
                }
            }
        } as any]
    };
}

/** Marker centres of the SVG series, relative to the container. */
function svgMarkerCentres(
    page: Page
): Promise<Array<{ x: number, y: number }>> {
    return page.evaluate((): Array<{ x: number, y: number }> => {
        const chart = (window as any).Highcharts.charts.filter(Boolean)[0],
            box = chart.container.getBoundingClientRect();

        return [...chart.container.querySelectorAll(
            '.highcharts-markers path, .highcharts-markers rect'
        )].map((el: Element): { x: number, y: number } => {
            const r = el.getBoundingClientRect();

            return {
                x: r.left - box.left + r.width / 2,
                y: r.top - box.top + r.height / 2
            };
        });
    });
}

/* *
 *
 *  Tests
 *
 * */

test.describe('GPU series rendering', () => {

    test.beforeEach(async ({ page }) => {
        await requireWebGPU(page);
    });

    test('puts its canvas over the plot box and draws on it', async ({
        page
    }) => {
        const chart = await createGPUChart(
            page, options('gpuline'), { css: CSS }
        );

        const canvas = await chart.evaluate((c): Record<string, number> => {
            const el = c.container.querySelector('canvas');

            if (!el) {
                throw new Error('The GPU series drew no canvas');
            }

            return {
                width: el.clientWidth,
                height: el.clientHeight,
                plotWidth: c.plotWidth,
                plotHeight: c.plotHeight
            };
        });

        // The canvas is the plot box, grown by the overflow a marker on
        // the edge would need. Without markers there is none.
        expect(canvas.width).toBe(canvas.plotWidth);
        expect(canvas.height).toBe(canvas.plotHeight);

        await captureChart(page);
        const bounds = await inkBounds(page);

        expect(bounds.count, 'something was drawn').toBeGreaterThan(100);
    });

    for (const inverted of [false, true]) {
        const orientation = inverted ? 'inverted' : 'upright';

        test(`covers the same box as the SVG series, ${orientation}`, async ({
            page
        }) => {
            await createGPUChart(
                page, options('gpuline', inverted), { css: CSS }
            );
            await captureChart(page);
            const gpu = await inkBounds(page);

            await createChart(page, options('line', inverted), { css: CSS });
            await captureChart(page);
            const svg = await inkBounds(page);

            for (const edge of ['left', 'top', 'right', 'bottom'] as const) {
                expect(
                    Math.abs(gpu[edge] - svg[edge]),
                    `${edge} edge: GPU ${gpu[edge]}, SVG ${svg[edge]}`
                ).toBeLessThanOrEqual(TOLERANCE);
            }
        });

        test(`draws a marker where the SVG one sits, ${orientation}`, async ({
            page
        }) => {
            // The SVG series is the reference: reading its markers off the
            // DOM needs no coordinate arithmetic of our own, which is the
            // part an inverted chart would get wrong.
            await createChart(
                page, options('line', inverted, true), { css: CSS }
            );
            const centres = await svgMarkerCentres(page);

            expect(
                centres,
                'the reference series drew its markers'
            ).toHaveLength(data.length);

            await createGPUChart(
                page, options('gpuline', inverted, true), { css: CSS }
            );
            await captureChart(page);

            for (const [i, centre] of centres.entries()) {
                expect(
                    await inkAt(page, centre.x, centre.y, 2),
                    `marker ${i} at ${Math.round(centre.x)}, ` +
                    `${Math.round(centre.y)}`
                ).toBeGreaterThan(0);
            }
        });
    }

    test('breaks a dashed stroke as much as the SVG one does', async ({
        page
    }) => {
        // Pixel counts are not comparable between the renderers, but the
        // share of a stroke that a dash pattern removes is.
        const withDash = (type: 'gpuline'|'line', dashStyle?: string) => {
            const opts = options(type);

            (opts.series as Array<Record<string, unknown>>)[0].dashStyle =
                dashStyle;

            return opts;
        };

        const measure = async (): Promise<number> => {
            await captureChart(page);
            return (await inkBounds(page, 128)).count;
        };

        const gpuDashed = await createGPUChart(
                page, withDash('gpuline', 'Dash'), { css: CSS }
            ).then(measure),
            gpuSolid = await createGPUChart(
                page, withDash('gpuline'), { css: CSS }
            ).then(measure),
            svgDashed = await createChart(
                page, withDash('line', 'Dash'), { css: CSS }
            ).then(measure),
            svgSolid = await createChart(
                page, withDash('line'), { css: CSS }
            ).then(measure);

        const gpuRatio = gpuDashed / gpuSolid,
            svgRatio = svgDashed / svgSolid;

        expect(gpuRatio, 'a dash removes part of the stroke')
            .toBeLessThan(0.9);
        expect(
            Math.abs(gpuRatio - svgRatio),
            `dashed share: GPU ${gpuRatio.toFixed(2)}, SVG ` +
            `${svgRatio.toFixed(2)}`
        ).toBeLessThan(0.12);
    });

    test('finds the point under the pointer without a k-d tree', async ({
        page
    }) => {
        await createGPUChart(
            page, options('gpuline', false, true), { css: CSS }
        );

        const centres = await svgMarkerCentres(page);

        // With markers on, the GPU series draws them but keeps no DOM, so
        // the reference positions come from the axes instead.
        const target = await page.evaluate((): { x: number, y: number } => {
            const chart = (window as any).Highcharts.charts
                    .filter(Boolean)[0],
                series = chart.series[0];

            return {
                x: series.xAxis.toPixels(3),
                y: series.yAxis.toPixels(50)
            };
        });

        expect(centres, 'the GPU series keeps no marker DOM')
            .toHaveLength(0);

        const found = await page.evaluate((at): Record<string, unknown> => {
            const chart = (window as any).Highcharts.charts
                .filter(Boolean)[0];

            chart.pointer.runPointActions({
                chartX: at.x,
                chartY: at.y
            });

            const point = chart.hoverPoint;

            return { x: point && point.x, y: point && point.y };
        }, target);

        expect(found.x, 'the fourth point is picked up').toBe(3);
        expect(found.y).toBe(50);
    });

});
