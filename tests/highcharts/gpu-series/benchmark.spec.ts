/* *
 *
 *  How the series compares with the two renderers it replaces.
 *
 *  Opt-in, because it needs a real adapter rather than SwiftShader and
 *  so a headed browser, which makes it unfit for CI:
 *
 *      GPU_BENCH=1 npx playwright test --project=gpu-series benchmark
 *
 *  Every renderer is made to prove it drew before its timings are
 *  kept: a renderer that silently fails is fast too.
 *
 * */

import type { Page } from '@playwright/test';

import { expect } from '@playwright/test';

import { createChart, test } from '~/fixtures.ts';

/* *
 *
 *  Constants
 *
 * */

/** Rows per series. */
const N = 1e6;

/** Timings kept per measurement, reported as the median. */
const REPS = 3;

/**
 * Doubles are what a datetime axis needs and what the series converts;
 * floats are what it copies to the card untouched, which needs an axis
 * whose values an f32 holds exactly, so row indices on a linear one.
 */
const SHAPES = ['doubles', 'floats'] as const;

/** What the proof chart reports about itself. */
interface Proof {
    rows: number;
    gpuCount: (number|null);
    directUpload: (boolean|null);
    boosted: boolean;
    pathLength: number;
}

/** Medians of one renderer on one shape, and what it drew. */
interface Timings {
    load: number;
    zoom: number;
    point: number;
    evidence: Proof;
}

/**
 * `boostThreshold: 0` is how a series opts out of boost, which matters
 * because the module is loaded on the page for all three.
 */
const RENDERERS = [{
    id: 'svg',
    series: { type: 'line', boostThreshold: 0 },
    // What the proof chart has to show, so that a renderer which drew
    // nothing cannot pass as the fastest one on the page.
    proof: (p: Proof): unknown => ({
        rows: p.rows,
        boosted: p.boosted,
        drewAPath: p.pathLength > 1e6
    }),
    expected: { rows: N, boosted: false, drewAPath: true }
}, {
    id: 'boost',
    series: { type: 'line', boostThreshold: 1000 },
    proof: (p: Proof): unknown => ({ rows: p.rows, boosted: p.boosted }),
    expected: { rows: N, boosted: true }
}, {
    id: 'gpuline',
    series: { type: 'gpuline' },
    proof: (p: Proof): unknown => ({ rows: p.rows, onCard: p.gpuCount }),
    expected: { rows: N, onCard: N }
}];

/* *
 *
 *  Functions
 *
 * */

/** Build, zoom and append, inside the page. */
function bench(
    page: Page,
    series: Record<string, unknown>,
    shape: string
): Promise<Timings> {
    return page.evaluate((args): Timings => {
        const { seriesOptions, columnShape, n, reps } = args,
            H = (window as any).Highcharts,
            wide = columnShape === 'doubles',
            start = Date.UTC(2020, 0, 1);

        const columns = (): Record<string, ArrayLike<number>> => {
            const Column = wide ? Float64Array : Float32Array,
                x = new Column(n),
                y = new Column(n);

            // Seeded, so every renderer and every run draws one series.
            let seed = 1,
                value = 0;

            const random = (): number => {
                seed = (seed * 1664525 + 1013904223) % 4294967296;
                return seed / 4294967296;
            };

            for (let i = 0; i < n; i++) {
                x[i] = wide ? start + i * 1000 : i;
                value += Math.sin(i / 1500) * 0.05 + (random() - 0.5);
                y[i] = value;
            }
            return { x, y };
        };

        const options = (): any => ({
            chart: { animation: false, width: 900, height: 500 },
            plotOptions: { series: { animation: false } },
            xAxis: wide ? { type: 'datetime' } : {},
            legend: { enabled: false },
            series: [Object.assign(
                { lineWidth: 1, dataTable: { columns: columns() } },
                seriesOptions
            )]
        });

        const container = document.getElementById('container'),
            load: Array<number> = [],
            zoom: Array<number> = [],
            point: Array<number> = [];

        // Thrown away, so that requesting an adapter or compiling a
        // shader for the first time is not counted as load time.
        H.chart(container, options()).destroy();

        for (let r = 0; r < reps; r++) {
            const t0 = performance.now(),
                chart = H.chart(container, options());

            load.push(performance.now() - t0);

            const axis = chart.xAxis[0],
                { dataMin, dataMax } = axis.getExtremes(),
                span = dataMax - dataMin,
                t1 = performance.now();

            axis.setExtremes(dataMin + span * 0.25, dataMin + span * 0.75);
            zoom.push(performance.now() - t1);
            axis.setExtremes(void 0, void 0);

            // Written through the table rather than `addPoint`, which
            // would add its own per-point bookkeeping to all three.
            const drawn = chart.series[0],
                table = drawn.dataTable,
                at = table.rowCount,
                t2 = performance.now();

            table.setRow({ x: wide ? start + at * 1000 : at, y: 0 }, at);
            drawn.isDirty = true;
            drawn.isDirtyData = true;
            chart.redraw(false);
            point.push(performance.now() - t2);

            chart.destroy();
        }

        const proof = H.chart(container, options()),
            drawn = proof.series[0],
            evidence = {
                rows: drawn.dataTable.rowCount,
                gpuCount: drawn.gpu ? drawn.gpu.count : null,
                directUpload: drawn.gpu ? drawn.gpu.directUpload : null,
                boosted: !!drawn.boosted,
                pathLength: drawn.graph ?
                    (drawn.graph.element.getAttribute('d') || '').length :
                    0
            };

        proof.destroy();

        const median = (a: Array<number>): number => Math.round(
            a.slice().sort((p, q): number => p - q)[Math.floor(a.length / 2)]
        );

        return {
            load: median(load),
            zoom: median(zoom),
            point: median(point),
            evidence
        };
    }, { seriesOptions: series, columnShape: shape, n: N, reps: REPS });
}

/* *
 *
 *  Tests
 *
 * */

// A real adapter rather than SwiftShader, which means a window.
test.use({
    headless: false,
    launchOptions: { args: ['--enable-unsafe-webgpu'] }
});

test.describe('benchmark', () => {

    test.skip(
        !process.env.GPU_BENCH,
        'Set GPU_BENCH=1 to run; it needs a real GPU and a headed browser'
    );

    for (const shape of SHAPES) {
        test(`a million rows as ${shape}`, async ({ page }) => {
            test.setTimeout(900000);

            // WebGPU is exposed only on a secure origin.
            await page.route('https://gpu-bench.test/blank',
                (route): Promise<void> => route.fulfill({
                    contentType: 'text/html',
                    body: '<!doctype html><html><body></body></html>'
                }));
            await page.goto('https://gpu-bench.test/blank');

            await createChart(page, { series: [{ type: 'line' }] }, {
                modules: ['modules/boost.src.js', 'modules/gpu-series.src.js']
            });

            const rows: Array<string> = [];

            for (const renderer of RENDERERS) {
                const result = await bench(page, renderer.series, shape),
                    proof = result.evidence;

                expect(
                    renderer.proof(proof),
                    `${renderer.id} drew what it claims`
                ).toEqual(renderer.expected);

                rows.push(
                    renderer.id.padEnd(9) +
                    String(result.load).padStart(7) +
                    String(result.zoom).padStart(7) +
                    String(result.point).padStart(7) +
                    '   ' + JSON.stringify(proof)
                );
            }

            console.log(
                `\n${shape}, ${N} rows, median of ${REPS}, in ms\n` +
                '         ' + 'load'.padStart(7) + 'zoom'.padStart(7) +
                'point'.padStart(7) + '\n' + rows.join('\n') + '\n'
            );
        });
    }
});
