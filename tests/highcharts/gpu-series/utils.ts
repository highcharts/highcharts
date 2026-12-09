import type { Page } from '@playwright/test';

import type { CreateChartConfig } from '~/fixtures.ts';

import { createChart, test } from '~/fixtures.ts';

/* *
 *
 *  Declarations
 *
 * */

declare global {
    interface Window {
        /**
         * One decoded screenshot, so that several questions can be asked
         * of a single capture.
         */
        capturedChart?: ImageData;
    }
}

/** Taken from `createChart`, so no namespace has to resolve here. */
type ChartOptions = Parameters<typeof createChart>[1];

/** The handle `createChart` hands back. */
type ChartHandle = Awaited<ReturnType<typeof createChart>>;

/** The renderer is internal, so only its presence is of interest here. */
interface GPUSeriesLike {
    type: string;
    gpu?: unknown;
}

/** Box of everything drawn, in CSS pixels of the container. */
export interface InkBounds {
    left: number;
    top: number;
    right: number;
    bottom: number;
    count: number;
}

/* *
 *
 *  Constants
 *
 * */

/** The module under test, as the chart template loads it. */
const GPU_MODULE = 'modules/gpu-series.src.js';

/** Any https origin will do; the body is replaced by `createChart`. */
const SECURE_BLANK = 'https://gpu-series.test/blank';

/* *
 *
 *  Functions
 *
 * */

/**
 * WebGPU is exposed only on a secure origin, and `page.setContent` alone
 * leaves the document on `about:blank`, which is not one. Navigating to a
 * fulfilled https route first gives the chart a secure origin to be built
 * in.
 */
async function secureOrigin(page: Page): Promise<void> {
    if (page.url().startsWith(SECURE_BLANK)) {
        return;
    }

    await page.route(SECURE_BLANK, (route): Promise<void> => route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html><body></body></html>'
    }));

    await page.goto(SECURE_BLANK);
}

/**
 * Skip the test where the browser cannot reach a GPU. Call from
 * `beforeEach`, so that a machine without WebGPU reports skipped tests
 * rather than failures that say nothing about the code.
 */
export async function requireWebGPU(page: Page): Promise<void> {
    await secureOrigin(page);

    const available = await page.evaluate(async (): Promise<boolean> => {
        if (!navigator.gpu) {
            return false;
        }
        return !!(await navigator.gpu.requestAdapter());
    });

    test.skip(!available, 'WebGPU is unavailable in this browser');
}

/**
 * Build a chart with the GPU series module loaded, and wait for the
 * device, which arrives after the first render and brings a redraw of
 * its own.
 */
export async function createGPUChart(
    page: Page,
    options: ChartOptions,
    config: Partial<CreateChartConfig> = {}
): Promise<ChartHandle> {
    await secureOrigin(page);

    // Merged rather than spread over, so that a caller passing `chart`
    // options of its own does not silently switch animation back on.
    const merged: ChartOptions = {
        ...options,
        chart: { animation: false, ...options.chart }
    };

    const chart = await createChart(
        page,
        merged,
        { modules: [GPU_MODULE], ...config }
    );

    await page.waitForFunction((): boolean => {
        const open = Highcharts.charts.filter(Boolean);

        return open.length > 0 && open.every((c): boolean => (
            (c.series as unknown as Array<GPUSeriesLike>)
                .every((s): boolean => s.type !== 'gpuline' || !!s.gpu)
        ));
    });

    return chart;
}

/* *
 *
 *  Pixels
 *
 * */

/**
 * A WebGPU canvas cannot be read back with `drawImage`, so what reaches
 * the screen is measured from a screenshot, decoded back into the page.
 *
 * Two states would otherwise leak in: a tooltip the pointer left behind
 * counts as ink, and clearing it eases the line back to its normal width,
 * which a capture taken too early catches half way.
 */
export async function captureChart(page: Page): Promise<void> {
    const hovered = await page.evaluate((): boolean => {
        let any = false;

        for (const chart of Highcharts.charts.filter(Boolean)) {
            any = any || !!chart.hoverSeries || !!chart.hoverPoint;
            chart.pointer?.reset(false, 0);
            chart.tooltip?.hide(0);
        }
        return any;
    });

    if (hovered) {
        await page.waitForTimeout(700);
    }

    await page.evaluate((): Promise<void> => new Promise<void>((done) => {
        requestAnimationFrame((): void => {
            requestAnimationFrame((): void => done());
        });
    }));

    const shot = await page.locator('#container').screenshot();

    await page.evaluate(async (src: string): Promise<void> => {
        const image = new Image();

        await new Promise((done): void => {
            image.onload = done;
            image.src = src;
        });

        const canvas = document.createElement('canvas');

        canvas.width = image.width;
        canvas.height = image.height;

        const context = canvas.getContext('2d');

        if (!context) {
            throw new Error('No 2d context to decode the capture into');
        }

        context.drawImage(image, 0, 0);
        window.capturedChart =
            context.getImageData(0, 0, canvas.width, canvas.height);
    }, 'data:image/png;base64,' + shot.toString('base64'));
}

/**
 * Where the drawing sits, rather than how many pixels it covers. The two
 * renderers antialias differently, so a pixel count is not comparable
 * between them, while the box they cover is.
 */
export function inkBounds(page: Page, cutoff = 200): Promise<InkBounds> {
    return page.evaluate((cut: number): InkBounds => {
        const image = window.capturedChart;

        if (!image) {
            throw new Error('Call captureChart() before reading ink');
        }

        const { data, width, height } = image;

        let left = width,
            top = height,
            right = -1,
            bottom = -1,
            count = 0;

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const at = (y * width + x) * 4;

                if (
                    data[at] < cut ||
                    data[at + 1] < cut ||
                    data[at + 2] < cut
                ) {
                    count++;
                    left = Math.min(left, x);
                    top = Math.min(top, y);
                    right = Math.max(right, x);
                    bottom = Math.max(bottom, y);
                }
            }
        }

        return { left, top, right, bottom, count };
    }, cutoff);
}

/** Non-background pixels within `radius` of a point of the container. */
export function inkAt(
    page: Page,
    x: number,
    y: number,
    radius = 6,
    cutoff = 200
): Promise<number> {
    return page.evaluate(({ cx, cy, r, cut }): number => {
        const image = window.capturedChart;

        if (!image) {
            throw new Error('Call captureChart() before reading ink');
        }

        const { data, width, height } = image,
            fromY = Math.max(0, cy - r),
            toY = Math.min(height - 1, cy + r),
            fromX = Math.max(0, cx - r),
            toX = Math.min(width - 1, cx + r);

        let count = 0;

        for (let py = fromY; py <= toY; py++) {
            for (let px = fromX; px <= toX; px++) {
                const at = (py * width + px) * 4;

                if (
                    data[at] < cut ||
                    data[at + 1] < cut ||
                    data[at + 2] < cut
                ) {
                    count++;
                }
            }
        }

        return count;
    }, { cx: Math.round(x), cy: Math.round(y), r: radius, cut: cutoff });
}
