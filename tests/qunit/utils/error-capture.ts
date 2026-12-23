/**
 * Enhanced error capture utilities for QUnit tests
 */

import type { Page } from '@playwright/test';
import type { QUnitErrorDetails } from '~/qunit/types.ts';
import { getCapturedConsoleLogs } from '~/qunit/utils/console-capture.ts';

/**
 * Captures comprehensive error details from a QUnit test execution
 */
export async function captureQUnitErrorDetails(
    page: Page,
    testPath: string
): Promise<QUnitErrorDetails> {
    // Capture QUnit-specific error information
    const [qunitResults, failedTests, failedAssertions] = await Promise.all([
        page.evaluate(() => window.__qunitResults__),
        page.evaluate(() => window.__qunitFailedTests__ || []),
        page.evaluate(() => window.__qunitFailedAssertions__ || [])
    ]);

    // Capture console/browser logs
    const consoleLogs = await getCapturedConsoleLogs(page);

    return {
        testPath,
        qunitResults: qunitResults ?? {
            failed: 0, passed: 0, skipped: 0, todo: 0, total: 0,
            status: 'failed', runtime: 0
        },
        failedTests: failedTests || [],
        failedAssertions: failedAssertions || [],
        browserLogs: consoleLogs.logs.map(log => log.message),
        consoleErrors: consoleLogs.errors.map(error => error.message),
        timing: {
            scriptLoad: 0, // Will be set by the caller
            testExecution: qunitResults?.runtime ?? 0,
            total: 0
        }
    };
}

/**
 * Registers reporters before a sample loads so script errors are captured.
 */
export async function setupEnhancedQUnitCallbacks(page: Page): Promise<void> {
    await page.evaluate(() => {
        const qunit = window.QUnit;
        const warmState = window.__qunitWarmState;
        const failedTests: NonNullable<Window['__qunitFailedTests__']> = [];
        const failedAssertions: NonNullable<
            Window['__qunitFailedAssertions__']
        > = [];
        window.__qunitFailedTests__ = failedTests;
        window.__qunitFailedAssertions__ = failedAssertions;
        const nativeSetTimeout = setTimeout;
        window.getFinalQUnitResults = async () => {
            // Let the browser deliver errors queued at the end of the run.
            await new Promise(resolve => nativeSetTimeout(resolve, 0));
            const results = window.__qunitResults__;
            if (!results) {
                throw new Error('QUnit did not publish its results');
            }
            if (warmState) {
                // Transfer error reporting to the worker before returning.
                warmState.resultsFinalized = true;
            }
            return results;
        };

        qunit.on('runEnd', ({ status, testCounts, runtime }) => {
            window.__qunitResults__ = { ...testCounts, status, runtime };
            // With no runnable cases, the Highcharts afterEach hook never runs.
            if (testCounts.total === testCounts.skipped) {
                try {
                    const { charts } = window.Highcharts as {
                        charts: ({
                            destroy?(): void;
                            renderer?: object;
                            template?: boolean;
                        } | undefined)[];
                    };
                    for (const chart of charts.slice()) {
                        if (chart?.renderer && !chart.template) {
                            chart.destroy?.();
                        }
                    }
                } catch (error) {
                    qunit.onUncaughtException(error);
                }
            }
        });

        qunit.on('testStart', ({ fullName }) => {
            window.__qunitCurrentTest__ = fullName.join(' > ');
        });

        qunit.on('testEnd', ({ fullName, status, errors, runtime }) => {
            delete window.__qunitCurrentTest__;
            if (status !== 'failed') {
                return;
            }

            const name = fullName.at(-1) ?? '';
            const module = fullName.slice(0, -1).join(' > ');
            failedTests.push({
                module,
                name,
                failures: [`${errors.length} assertion failure(s)`],
                runtime,
                stack: errors[0]?.stack
            });

            // QUnit releases actual/expected after dispatching testEnd.
            for (const { actual, expected, message, stack } of errors) {
                failedAssertions.push({
                    result: false,
                    actual,
                    expected,
                    message: message ?? '',
                    source: stack,
                    module,
                    name,
                    runtime,
                    stack
                });
            }
        });

        qunit.on('error', error => {
            if (warmState?.resultsFinalized) {
                return;
            }
            const message = typeof error === 'string' ? error :
                error instanceof Error ? error.message : 'Unknown error';
            const stack = error instanceof Error ? error.stack : undefined;
            const results = window.__qunitResults__;
            if (results) {
                // The QUnit snapshot does not include errors after runEnd.
                results.failed++;
                results.total++;
                results.status = 'failed';
            }
            failedAssertions.push({
                result: false,
                name: results ? 'Uncaught error after QUnit runEnd' :
                    'Uncaught error',
                message,
                actual: error instanceof Error ? undefined : error,
                expected: undefined,
                runtime: 0,
                stack
            });
        });
    });
}
