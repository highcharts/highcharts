/* eslint-disable playwright/no-conditional-in-test */
import type { Page, BrowserContext } from '@playwright/test';
import { test } from '@playwright/test';
import { setupRoutes } from '~/fixtures.ts';
import {
    getKarmaScripts,
    getSample,
    setTestingOptions,
    transpileTS
} from '~/utils.ts';
import { basename, join, dirname } from 'node:path';
import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import {
    appendError,
    readReference,
    readReferenceFailures,
    recordCandidateResult,
    writeReference,
    writeUncomparedCandidate
} from './visual-results.ts';
import { selectVisualSamples } from './visual-samples.ts';
import { captureVisualSVG } from './visual-capture.ts';
import { injectVisualSampleStyles } from './visual-styles.ts';
import { setVisualTime } from './visual-clock.ts';
import {
    compareVisualSVGs,
    type VisualComparator
} from './visual-comparison.ts';

type BrowserRuntimeError = {
    message: string;
    stack?: string;
};

type VisualWindow = Window & {
    VisualComparator?: VisualComparator;
    visualTestUnhandledRejection?: BrowserRuntimeError;
    visualTestUnhandledRejectionListener?: (
        event: PromiseRejectionEvent
    ) => void;
};

function transformVisualSampleScript(script: string | undefined): string {
    let transformed = script ?? '';

    transformed = transformed.replace(/setInterval/g, 'Highcharts.noop');

    transformed = transformed.replace(
        /enableSimulation:\s*true/g,
        'enableSimulation: false'
    );

    transformed = transformed.replace(/(\s)animation:\s/g, '$1_animation: ');

    // Playwright aborts /favicon.ico requests before route handlers can run.
    transformed = transformed.replaceAll(
        'https://www.highcharts.com/favicon.ico',
        'https://wp-assets.highcharts.com/www-highcharts-com/blog/wp-content/uploads/2021/05/19085042/favicon-1.ico'
    );

    return `;(function () {\n${transformed.trim()}\n}).call(window);`;
}

function throwRuntimeError(
    runtimeError: BrowserRuntimeError | undefined
): void {
    if (runtimeError) {
        throw new Error(
            `${runtimeError.message}${
                runtimeError.stack ?
                    `\n${runtimeError.stack}` :
                    ''
            }`
        );
    }
}

const root = process.cwd();
const referenceMode = process.env.VISUAL_TEST_REFERENCE === '1';
const referenceFailures = referenceMode ? [] : readReferenceFailures(root);
const runtimeErrorMode = process.env.VISUAL_TEST_RUNTIME_ERROR;

const defaultPageContent = '<div id="container" style="width: 600px; margin 0 auto"></div>';

const pageTemplate = (bodyContent = '') =>
    `<!DOCTYPE html>
<html>
    <body>
        <div data-test-container>
            ${bodyContent}
        </div>
    </body>
</html>`;

function createAnimatedGif(
    referencePixels: Uint8Array,
    candidatePixels: Uint8Array,
    width: number,
    height: number
): Uint8Array {
    const palette = quantize(referencePixels, 256);
    const gif = GIFEncoder();

    [referencePixels, candidatePixels].forEach(frame => {
        gif.writeFrame(applyPalette(frame, palette), width, height, {
            palette,
            delay: 500
        });
    });
    gif.finish();

    return gif.bytes();
}

const samples = selectVisualSamples(root, {
    manifest: process.env.VISUAL_TEST_MANIFEST,
    filter: process.env.VISUAL_TEST_PATH
});
const batchCount = Number(process.env.VISUAL_TEST_BATCHES || 1);

function defineBatch(batch: number): void {
    test.describe.configure({
        mode: 'default',
        // Allow for chart/data readiness, canvas drawing and comparison.
        timeout: 45_000,
    });

    let page: Page | undefined;
    let context: BrowserContext | undefined;
    let chartPage: Page | undefined;
    let dashboardPage: Page | undefined;

    // eslint-disable-next-line @typescript-eslint/no-misused-promises
    process.once('SIGINT', async () => {
        console.log('\nReceived SIGINT, closing browser...');
        if (page) {
            await page.close().catch(() => {});
        }
        if (context) {
            await context.close().catch(() => {});
        }
        process.exit(130);
    });

    // Connectors use the data layer present at load time. Keep Dashboard
    // connectors separate from the standalone connectors used by chart demos.
    async function createVisualPage(dashboardAssets: boolean): Promise<Page> {
        const page = await context.newPage();
        await setVisualTime(page);

        await setupRoutes(page);

        await page.setContent(pageTemplate(defaultPageContent));

        const scripts = [
            ...(await getKarmaScripts()),
            ...(dashboardAssets ? [
                join('code', 'grid', 'grid-pro.src.js'),
                join('code', 'dashboards', 'dashboards.src.js'),
                join('code', 'dashboards', 'modules', 'layout.src.js'),
                join('code', 'dashboards', 'modules', 'math-modifier.src.js')
            ] : []),
            join('node_modules', '@highcharts', 'connectors-morningstar',
                'connectors-morningstar.js'),
            join('node_modules', '@highcharts', 'connectors-morningstar',
                'connectors-morningstar-dws.js'),
            join('tmp', 'json-sources.js'),
            join('test', 'visual-comparator.js'),
            join('tests', 'visual', 'visual-setup.js')
        ];

        for (const script of scripts) {
            await page.addScriptTag({
                path: script
            });
        }

        await page.waitForFunction(
            () => window.HCVisualSetup?.initialized === true &&
                !!(window as VisualWindow).VisualComparator
        );
        await page.evaluate(() => {
            window.HCVisualSetup?.markOptionsClean();
        });
        return page;
    }

    test.beforeAll(async ({ browser }) => {
        context ??= await browser.newContext({
            viewport: { width: 800, height: 600 },
            colorScheme: 'light'
        });
        await context.setOffline(true);
        chartPage = page = await createVisualPage(false);
    });

    test.afterEach(async () => {
        if (!page) {
            return;
        }
        await page.evaluate(() => window.HCVisualSetup?.afterSample());
    });

    test.afterAll(async () => {
        if (page) {
            await page.close();
            page = undefined;
        }
        if (context) {
            await context.close();
            context = undefined;
        }
    });

    const batchSamples = samples.filter(
        (_, index) => index % batchCount === batch
    );
    for (const { id: visualSamplePath, path: samplePath } of batchSamples) {
        // The visual reporter validates outcomes across all samples.
        // eslint-disable-next-line playwright/expect-expect
        test(`${visualSamplePath}`, async () => {
            const referenceFailure = referenceFailures.find(failure =>
                failure.sample === visualSamplePath
            );
            const sample = getSample(
                dirname(samplePath), true, basename(samplePath)
            );
            if (sample.script && samplePath.endsWith('.ts')) {
                sample.script = transpileTS(sample.script);
            }

            let scriptHandle: Awaited<ReturnType<Page['addScriptTag']>> | undefined;
            let pageError: BrowserRuntimeError | undefined;
            let sampleFailed = false;
            const pageErrorListener = (error: Error): void => {
                if (!pageError) {
                    pageError = {
                        message: error.message,
                        stack: error.stack
                    };
                }
            };
            try {
                if (sample.html?.includes('/dashboards/')) {
                    dashboardPage ??= await createVisualPage(true);
                    page = dashboardPage;
                } else {
                    page = chartPage ??= await createVisualPage(false);
                }
                if (!page) {
                    throw new Error('Page not initialized');
                }

                await page.evaluate(body => {
                    window.HCVisualSetup?.beforeSample();

                    const testContainer = document.querySelector('div[data-test-container]');
                    testContainer.innerHTML = body;
                }, sample.html ?? defaultPageContent);

                await setTestingOptions(page);

                await page.evaluate(() => {
                    window.HCVisualSetup?.markOptionsClean();

                    if (window.Highcharts) {
                        (window.Highcharts as any).setOptions({
                            chart: {
                                events: {
                                    load: function () {
                                        (window as any).setHCStyles(this);
                                    }
                                }
                            }
                        });
                    }
                });

                // Inject CSS for styled mode like karma-conf.js does
                const transformedScript = transformVisualSampleScript(
                    sample.script
                );
                const isStyledMode = transformedScript.indexOf('styledMode: true') !== -1;

                await injectVisualSampleStyles(
                    page,
                    isStyledMode,
                    sample.css
                );

                // Load script with timeout handling
                page.on('pageerror', pageErrorListener);
                await page.evaluate(() => {
                    const visualWindow = window as VisualWindow;
                    const listener = (event: PromiseRejectionEvent): void => {
                        if (visualWindow.visualTestUnhandledRejection) {
                            return;
                        }

                        const reason = event.reason;
                        visualWindow.visualTestUnhandledRejection =
                            reason instanceof Error ? {
                                message: reason.message,
                                stack: reason.stack
                            } : {
                                message: String(reason)
                            };
                    };
                    visualWindow.visualTestUnhandledRejectionListener =
                        listener;
                    window.addEventListener(
                        'unhandledrejection',
                        listener
                    );
                });
                scriptHandle = await page.addScriptTag({
                    content: transformedScript
                });

                if (runtimeErrorMode === 'pageerror') {
                    const controlledPageError = page.waitForEvent('pageerror', {
                        predicate: error =>
                            error.message === 'Controlled visual pageerror'
                    });
                    await page.evaluate(() => {
                        queueMicrotask(() => {
                            throw new Error('Controlled visual pageerror');
                        });
                    });
                    await controlledPageError;
                } else if (runtimeErrorMode === 'unhandledrejection') {
                    await page.evaluate(() => {
                        const promise = Promise.resolve();
                        window.dispatchEvent(
                            new PromiseRejectionEvent('unhandledrejection', {
                                promise,
                                reason: new Error(
                                    'Controlled visual unhandledrejection'
                                )
                            })
                        );
                    });
                    await page.waitForFunction(
                        () => !!(window as VisualWindow)
                            .visualTestUnhandledRejection
                    );
                }

                const getRuntimeError = async () => pageError ??
                    await page.evaluate(() =>
                        (window as VisualWindow).visualTestUnhandledRejection
                    );
                const captureStart = performance.now();
                const candidateSVG = await captureVisualSVG(page).catch(
                    async (error: unknown) => {
                        // A closed page must not replace the capture error.
                        const runtime = await getRuntimeError().catch(
                            () => undefined
                        );
                        if (runtime && error instanceof Error) {
                            throw new Error(
                                `${error.message}\n${runtime.stack || runtime.message}`
                            );
                        }
                        throw error;
                    }
                );
                test.info().annotations.push({
                    type: 'visual-capture-ms',
                    description: String(performance.now() - captureStart)
                });

                if (referenceMode || referenceFailure) {
                    throwRuntimeError(await getRuntimeError());
                    if (referenceMode) {
                        writeReference(root, visualSamplePath, candidateSVG);
                    } else {
                        writeUncomparedCandidate(
                            root, visualSamplePath, candidateSVG
                        );
                    }
                } else {
                    const referenceSVG = readReference(root, visualSamplePath);
                    const comparisonStart = performance.now();
                    const comparison = await compareVisualSVGs(
                        page,
                        referenceSVG,
                        candidateSVG
                    );
                    test.info().annotations.push({
                        type: 'visual-comparison-ms',
                        description: String(performance.now() - comparisonStart)
                    });

                    throwRuntimeError(await getRuntimeError());

                    if (comparison.difference) {
                        if (
                            !comparison.referencePixels ||
                            !comparison.candidatePixels
                        ) {
                            throw new Error('Missing pixels for visual diff GIF.');
                        }

                        recordCandidateResult(
                            root,
                            visualSamplePath,
                            comparison.difference,
                            candidateSVG,
                            createAnimatedGif(
                                Buffer.from(
                                    comparison.referencePixels, 'base64'
                                ),
                                Buffer.from(
                                    comparison.candidatePixels, 'base64'
                                ),
                                comparison.width,
                                comparison.height
                            )
                        );
                    } else {
                        recordCandidateResult(root, visualSamplePath, 0);
                    }
                }
            } catch (error) {
                appendError(
                    root,
                    `Visual test failed for ${visualSamplePath}: ${
                        error instanceof Error ? error.message : String(error)
                    }`
                );
                sampleFailed = true;
                throw error;
            } finally {
                if (page) {
                    page.off('pageerror', pageErrorListener);
                    await page.evaluate(() => {
                        const visualWindow = window as VisualWindow;
                        const listener =
                            visualWindow.visualTestUnhandledRejectionListener;
                        if (listener) {
                            window.removeEventListener(
                                'unhandledrejection',
                                listener
                            );
                        }
                        delete visualWindow.visualTestUnhandledRejection;
                        delete visualWindow
                            .visualTestUnhandledRejectionListener;
                    });
                }
                if (page && scriptHandle) {
                    await scriptHandle.evaluate(
                        (element: HTMLScriptElement) => {
                            element.id = 'visual-test-script';
                        }
                    );
                }
                if (sampleFailed && page) {
                    await page.evaluate(() =>
                        window.HCVisualSetup.afterSample()
                    );
                    await page.close();
                    if (page === chartPage) {
                        chartPage = undefined;
                    } else {
                        dashboardPage = undefined;
                    }
                    page = undefined;
                    // Successful cleanup distinguishes a sample error from
                    // a browser or environment failure that prevents cleanup.
                    test.info().annotations.push({
                        type: 'visual-sample-error'
                    });
                }
            }
        });
    }
}

test.describe('Visual tests', () => {
    test.describe.configure({ mode: 'parallel' });
    for (let batch = 0; batch < Math.min(batchCount, samples.length); batch++) {
        test.describe(`Batch ${batch + 1}`, () => {
            defineBatch(batch);
        });
    }
});
