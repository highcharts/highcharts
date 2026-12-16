import { test, expect } from '~/fixtures.ts';

import { createGPUChart, requireWebGPU } from './utils.ts';

/** Enough markers to be worth the GPU, few enough to stay quick. */
function cloud(count = 20000): {
    columns: Record<string, Float64Array>;
} {
    const x = new Float64Array(count),
        y = new Float64Array(count);

    for (let i = 0; i < count; i++) {
        x[i] = i;
        y[i] = Math.sin(i / 500) * 80 + ((i * 7919) % 100) / 10;
    }

    return { columns: { x, y } };
}

test.describe('GPU scatter series', () => {

    test.beforeEach(async ({ page }) => {
        await requireWebGPU(page);
    });

    test('registers as its own type and draws on the GPU', async ({
        page
    }) => {
        const chart = await createGPUChart(page, {
            series: [{ type: 'gpuscatter', dataTable: cloud() } as any]
        });

        const result = await chart.evaluate((
            c
        ): Record<string, unknown> => {
            const s = c.series[0] as any;

            return {
                registered: !!(window as any).Highcharts
                    .seriesTypes.gpuscatter,
                type: s.type,
                renderer: !!s.gpu,
                points: s.points.length,
                graph: !!s.graph,
                canvases: c.container.querySelectorAll('canvas').length
            };
        });

        expect(result.registered, 'the type is registered').toBe(true);
        expect(result.type).toBe('gpuscatter');
        expect(result.renderer, 'a renderer is attached').toBe(true);
        expect(result.points, 'no Point objects are built').toBe(0);
        expect(result.graph, 'no SVG graph element').toBe(false);
        expect(result.canvases, 'it draws on a canvas').toBeGreaterThan(0);
    });

    /**
     * The point of a second type: everything but the shape comes from
     * the shared base, and the shape is the absence of a stroke.
     */
    test('shares the base with the line series but draws no graph',
        async ({ page }) => {
            const chart = await createGPUChart(page, {
                series: [{ type: 'gpuscatter', dataTable: cloud() } as any]
            });

            const result = await chart.evaluate((
                c
            ): Record<string, unknown> => {
                const H = (window as any).Highcharts,
                    s = c.series[0] as any,
                    base = H.seriesTypes.gpuline.prototype;

                return {
                    // Both types answer through the same inherited code.
                    sharesTranslate: s.translate === base.translate,
                    sharesSearch: s.searchPoint === base.searchPoint,
                    sharesExtremes: s.getExtremes === base.getExtremes,
                    lineWidth: s.stateLineWidth(),
                    markers: s.hasMarkers(),
                    stepMode: s.stepMode()
                };
            });

            expect(result.sharesTranslate, 'translate comes from the base')
                .toBe(true);
            expect(result.sharesSearch, 'the hit test comes from the base')
                .toBe(true);
            expect(result.sharesExtremes, 'extremes come from the base')
                .toBe(true);
            expect(result.lineWidth, 'a scatter draws no stroke').toBe(0);
            expect(result.stepMode, 'and nothing to step between').toBe(0);
            expect(result.markers, 'markers are always on').toBe(true);
        });

    test('finds a marker under the pointer', async ({ page }) => {
        const chart = await createGPUChart(page, {
            series: [{ type: 'gpuscatter', dataTable: cloud(2000) } as any]
        });

        const found = await chart.evaluate((c): Record<string, unknown> => {
            const series = c.series[0];

            c.pointer.runPointActions({
                chartX: series.xAxis.toPixels(1000, false),
                chartY: series.yAxis.toPixels(
                    (series.getColumn('y') as ArrayLike<number>)[1000],
                    false
                )
            } as any);

            const point = c.hoverPoint;

            return { x: point && point.x, hasPoint: !!point };
        });

        expect(found.hasPoint, 'a point was picked up').toBe(true);
        expect(found.x, 'and it is the one under the pointer').toBe(1000);
    });

});
