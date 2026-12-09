import { test, expect } from '~/fixtures.ts';

import { createGPUChart, requireWebGPU } from './utils.ts';

/** A dataset large enough to be worth the GPU, small enough to be quick. */
const data = Array.from(
    { length: 20000 },
    (_, i): number => Math.sin(i / 300) * 100
);

/**
 * The series carries no `data` option: it reads typed-array columns, so
 * that is what the tests give it.
 */
function columns(
    values: Array<number> = data
): { columns: Record<string, Array<number>> } {
    return {
        columns: {
            x: values.map((_, i): number => i),
            y: values
        }
    };
}

test.describe('GPU series module', () => {

    test.beforeEach(async ({ page }) => {
        await requireWebGPU(page);
    });

    test('registers the gpuline type with defaults of its own', async ({
        page
    }) => {
        const chart = await createGPUChart(page, {
            series: [{ type: 'gpuline', dataTable: columns() } as any]
        });

        const result = await chart.evaluate((c): Record<string, unknown> => {
            const options = (window as any).Highcharts.getOptions();

            return {
                type: c.series[0].type,
                registered: !!(window as any).Highcharts
                    .seriesTypes.gpuline,
                // A shared defaults object would let an update of one
                // type leak into the other.
                sharesLineDefaults:
                    options.plotOptions.gpuline === options.plotOptions.line
            };
        });

        expect(result.type).toBe('gpuline');
        expect(result.registered, 'series type is registered').toBe(true);
        expect(
            result.sharesLineDefaults,
            'gpuline defaults are a copy, not the line defaults'
        ).toBe(false);
    });

    test('draws the same legend symbol as a line series', async ({ page }) => {
        // `legendSymbol` was the only thing this type inherited from
        // LineSeries, so nothing else covers it.
        const read = async (type: string): Promise<unknown> => {
            await createGPUChart(page, {
                legend: { enabled: true },
                series: [{ type, dataTable: columns(data.slice(0, 50)) }]
            });

            return page.evaluate(() => {
                const chart = Highcharts.charts.filter(Boolean)[0];

                return [...chart.container.querySelectorAll(
                    '.highcharts-legend-item > *'
                )].map((el): string => el.tagName.toLowerCase()).join(',');
            });
        };

        const gpu = await read('gpuline');

        // Asserted outright, so that an empty reading cannot pass by
        // matching an equally empty one.
        expect(gpu, 'a line marker is two paths and a label')
            .toBe('path,path,text');
        expect(gpu).toBe(await read('line'));
    });

    test('draws without point objects or an SVG graph', async ({ page }) => {
        const chart = await createGPUChart(page, {
            series: [{ type: 'gpuline', dataTable: columns() } as any]
        });

        const result = await chart.evaluate((c): Record<string, unknown> => {
            const s = c.series[0] as any;

            return {
                renderer: !!s.gpu,
                points: s.points.length,
                graph: !!s.graph,
                canvases: c.container.querySelectorAll('canvas').length
            };
        });

        expect(result.renderer, 'the GPU renderer is attached').toBe(true);
        expect(result.points, 'no Point objects are built').toBe(0);
        expect(result.graph, 'no SVG graph element is built').toBe(false);
        expect(result.canvases, 'the series draws on a canvas')
            .toBeGreaterThan(0);
    });

    test('leaves a plain line series alone, whatever boostThreshold says',
        async ({ page }) => {
            const chart = await createGPUChart(page, {
                series: [{ type: 'line', boostThreshold: 1, data } as any]
            });

            const result = await chart.evaluate((
                c
            ): Record<string, unknown> => {
                const s = c.series[0] as any;

                return { renderer: !!s.gpu, graph: !!s.graph };
            });

            expect(
                result.renderer,
                'the threshold no longer moves a series onto the GPU'
            ).toBe(false);
            expect(result.graph, 'it still renders in SVG').toBe(true);
        });

    test('keeps drawing data labels, which need points of their own',
        async ({ page }) => {
            const chart = await createGPUChart(page, {
                series: [{
                    type: 'gpuline',
                    dataTable: columns(data.slice(0, 40)),
                    dataLabels: { enabled: true }
                } as any]
            });

            const result = await chart.evaluate((
                c
            ): Record<string, unknown> => ({
                labels: c.container
                    .querySelectorAll('.highcharts-data-label').length,
                points: (c.series[0] as any).points.length
            }));

            expect(result.labels, 'labels are drawn').toBeGreaterThan(0);
            expect(
                result.points,
                'the series itself still holds no points'
            ).toBe(0);
        });

    test('gathers every GPU series into a shared tooltip', async ({
        page
    }) => {
        await createGPUChart(page, {
            tooltip: { shared: true },
            series: [0, 40, 80].map((offset) => ({
                type: 'gpuline',
                dataTable: columns(data.map((v): number => v + offset))
            }))
        });

        const rows = await page.evaluate((): number => {
            const chart = (window as any).Highcharts.charts
                .filter(Boolean)[0];

            chart.pointer.runPointActions({
                chartX: chart.plotLeft + chart.plotWidth / 2,
                chartY: chart.plotTop + chart.plotHeight / 2
            });

            return chart.hoverPoints ? chart.hoverPoints.length : 0;
        });

        expect(rows, 'all three series reach the tooltip').toBe(3);
    });

});

test.describe('GPU series options outside the documented contract', () => {

    test.beforeEach(async ({ page }) => {
        await requireWebGPU(page);
    });

    /**
     * The series has no SVG renderer behind it and guards nothing at
     * runtime: what it cannot draw is stated in the options type and the
     * API reference. So the rule is the same for every entry here --
     * keep drawing, do not throw, and never hand over to SVG.
     */
    const outside: Array<[string, Record<string, unknown>]> = [
        ['a logarithmic axis', { yAxis: { type: 'logarithmic' } }],
        ['an odd dash pattern', { series: [{ dashStyle: '4,3,2' }] }],
        ['a dash pattern of too many runs', {
            series: [{ dashStyle: '1,1,1,1,1,1,1,1,1,1' }]
        }],
        ['an image marker symbol', {
            series: [{ marker: { enabled: true, symbol: 'url(none.png)' } }]
        }],
        ['a zone carrying a fillColor', {
            series: [{ zones: [{ value: 0, fillColor: '#ff0000' }, {}] }]
        }],
        ['a zone carrying a dashStyle', {
            series: [{ zones: [{ value: 0, dashStyle: 'Dot' }, {}] }]
        }],
        ['zones on the x axis', {
            series: [{ zoneAxis: 'x', zones: [{ value: 5000 }, {}] }]
        }],
        ['stacking', { series: [{ stacking: 'normal' }] }],
        ['clip turned off', { series: [{ clip: false }] }],
        ['a round linecap', { series: [{ linecap: 'round' }] }]
    ];

    for (const [name, patch] of outside) {
        test(`keeps drawing with ${name}`, async ({ page }) => {
            const errors: Array<string> = [];

            page.on('pageerror', (e) => errors.push(e.message));

            const chart = await createGPUChart(page, {
                // Positive values, so that a logarithmic axis is a test of
                // this series rather than of the core's own guard.
                series: [{
                    type: 'gpuline',
                    dataTable: columns(data.map((v): number => v + 200))
                } as any]
            });

            await chart.evaluate((c, p): void => {
                c.update(p);
            }, patch);

            const result = await chart.evaluate((
                c
            ): Record<string, unknown> => {
                const s = c.series[0] as any;

                return { renderer: !!s.gpu, graph: !!s.graph };
            });

            expect(errors, `drawing with ${name} threw`).toEqual([]);
            expect(result.renderer, 'still drawn on the GPU').toBe(true);
            expect(result.graph, 'no SVG fallback').toBe(false);
        });
    }

});

test.describe('GPU series option updates', () => {

    test.beforeEach(async ({ page }) => {
        await requireWebGPU(page);
    });

    const updates: Array<[string, Record<string, unknown>]> = [
        ['lineWidth', { series: [{ lineWidth: 6 }] }],
        ['dashStyle', { series: [{ dashStyle: 'Dash' }] }],
        ['markers', { series: [{ marker: { enabled: true, radius: 5 } }] }],
        ['an inverted chart', { chart: { inverted: true } }],
        ['a reversed x axis', { xAxis: { reversed: true } }],
        ['a reversed y axis', { yAxis: { reversed: true } }]
    ];

    for (const [name, patch] of updates) {
        test(`survives an update of ${name}`, async ({ page }) => {
            const chart = await createGPUChart(page, {
                series: [{ type: 'gpuline', dataTable: columns() } as any]
            });

            await chart.evaluate((c, p): void => {
                c.update(p);
            }, patch);

            const result = await chart.evaluate((
                c
            ): Record<string, unknown> => {
                const s = c.series[0] as any;

                return { renderer: !!s.gpu, points: s.points.length };
            });

            expect(result.renderer, 'the renderer stays attached').toBe(true);
            expect(result.points, 'still no point objects').toBe(0);
        });
    }

});
