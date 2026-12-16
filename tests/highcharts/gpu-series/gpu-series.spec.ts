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

test.describe('GPU series data updates', () => {

    test.beforeEach(async ({ page }) => {
        await requireWebGPU(page);
    });

    /**
     * Double columns are walked on the main thread: the compute pass
     * reassembles them from their halves and the result drifts, which
     * shows as marks beside the axis once zoomed in. What this holds is
     * that the extremes are right whichever path built the buffer.
     */
    test('reports the extremes of double columns correctly', async ({
        page
    }) => {
        const chart = await createGPUChart(page, {
            xAxis: { type: 'datetime' },
            series: [{ type: 'gpuline' } as any]
        });

        type Report = Record<string, unknown>;

        const result = await chart.evaluate(async (c): Promise<Report> => {
            const N = 100000,
                x = new Float64Array(N),
                y = new Float64Array(N);

            let low = Infinity,
                high = -Infinity;

            for (let i = 0; i < N; i++) {
                x[i] = Date.UTC(2020, 0, 1) + i * 60000;
                y[i] = Math.sin(i / 300) * 100 + i / N;
                low = Math.min(low, y[i]);
                high = Math.max(high, y[i]);
            }

            const series = c.series[0];

            series.update({ dataTable: { columns: { x, y } } } as any, true);

            await new Promise((done): void => {
                const poll = (): void => {
                    if ((series as any).gpu?.boundsKnown) {
                        done(null);
                        return;
                    }
                    requestAnimationFrame(poll);
                };

                poll();
            });

            const gpu = (series as any).gpu;

            return {
                onDevice: gpu.usingDevicePass,
                dataMin: c.yAxis[0].dataMin,
                dataMax: c.yAxis[0].dataMax,
                low,
                high,
                ticks: Object.keys(c.yAxis[0].ticks).length
            };
        });

        expect(result.onDevice, 'doubles take the walk for now')
            .toBe(false);

        // f32 is what the buffer holds, so the bounds land within its
        // resolution of the double the column carried.
        expect(
            Math.abs((result.dataMin as number) - (result.low as number))
        ).toBeLessThan(0.01);
        expect(
            Math.abs((result.dataMax as number) - (result.high as number))
        ).toBeLessThan(0.01);
        expect(result.ticks, 'the axis scaled to them')
            .toBeGreaterThan(1);
    });

    /**
     * Appending rows sends only the tail of the buffer. The table says
     * which row changed, and everything before it is already resident.
     */
    test('appends rows without rebuilding the buffer', async ({ page }) => {
        const chart = await createGPUChart(page, {
            series: [{ type: 'gpuline' } as any]
        });

        const result = await chart.evaluate((c): Record<string, unknown> => {
            const series = c.series[0],
                size = 20000,
                x = new Float64Array(size),
                y = new Float64Array(size);

            for (let i = 0; i < size; i++) {
                x[i] = i;
                y[i] = Math.sin(i / 300) * 100;
            }
            series.update({ dataTable: { columns: { x, y } } } as any, true);

            const gpu = (series as any).gpu,
                before = gpu.count;

            // Mark the buffer, so a rebuild is visible as its loss.
            gpu.__marker = {};

            for (let i = 0; i < 5; i++) {
                series.addPoint([before + i, 500 + i], false, false);
            }
            c.redraw(false);

            return {
                before,
                after: gpu.count,
                rows: series.dataTable.rowCount,
                sameRenderer: gpu.__marker !== void 0
            };
        });

        expect(result.after, 'the five new rows are drawn')
            .toBe((result.before as number) + 5);
        expect(result.rows).toBe(result.after);
        expect(result.sameRenderer, 'the renderer was not replaced')
            .toBe(true);
    });

    /**
     * `dataTable` with typed-array columns is the only input this series
     * takes, so updating through it has to work. It did not: `merge`
     * walked a typed array into a plain object of indices, and the table
     * then failed on `column.slice`.
     */
    test('takes new typed-array columns through update()', async ({
        page
    }) => {
        const errors: Array<string> = [];

        page.on('pageerror', (e) => errors.push(e.message));

        const chart = await createGPUChart(page, {
            series: [{ type: 'gpuline', dataTable: columns() } as any]
        });

        const after = await chart.evaluate((c): Record<string, unknown> => {
            const series = c.series[0],
                raised = series.getColumn('y')?.map
                    ? Array.from(series.getColumn('y') as ArrayLike<number>)
                        .map((v): number => v + 1000) :
                    [];

            series.update({
                dataTable: { columns: { y: new Float64Array(raised) } }
            } as any, true);

            const y = series.getColumn('y') as ArrayLike<number>;

            return {
                renderer: !!(series as any).gpu,
                first: y[0],
                isTyped: ArrayBuffer.isView(y)
            };
        });

        expect(errors, 'updating through dataTable threw').toEqual([]);
        expect(after.renderer, 'still drawn on the GPU').toBe(true);
        expect(after.isTyped, 'the column is still a typed array')
            .toBe(true);
        expect(after.first, 'the new values reached the table')
            .toBeGreaterThan(900);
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
