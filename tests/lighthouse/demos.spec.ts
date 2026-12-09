import type { Browser } from '@playwright/test';
import type { Result } from 'lighthouse';

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';

import { chromium, expect, test } from '@playwright/test';
import lighthouse, { desktopConfig } from 'lighthouse';

import { startSampleServer, type SampleServer } from './server';

/**
 * The audited samples. The tag selects the samples of a product, e.g.
 * `--grep @grid`. The page must show the `rendered` element before the audit.
 */
const demos = [{
    path: 'dashboards/demo/minimal',
    tag: '@dashboards',
    rendered: '.highcharts-dashboards-component'
}, {
    path: 'grid-lite/demo/minimal',
    tag: '@grid',
    rendered: '.hcg-table'
}];

const reportsDir = join(__dirname, '../../tmp/lighthouseReports');

// `base` for the reference build, `actual` for the build under test
const run = process.env.LIGHTHOUSE_RUN === 'base' ? 'base' : 'actual';

// How much lower the performance score of `actual` may be than of `base`
const wiggleRoom = 0.03;

/**
 * Returns a free port for the DevTools protocol, which Lighthouse connects to.
 */
async function getFreePort(): Promise<number> {
    const server = createServer();

    await new Promise<void>(resolve => {
        server.listen(0, '127.0.0.1', resolve);
    });

    const address = server.address();

    await new Promise(resolve => {
        server.close(resolve);
    });

    if (!address || typeof address === 'string') {
        throw new Error('No free port for the DevTools protocol');
    }

    return address.port;
}

/**
 * Returns the performance score of the `base` report to compare with, or 0 when
 * there is none.
 */
async function getBaseScore(fileName: string): Promise<number> {
    if (run === 'base') {
        return 0;
    }

    try {
        const report = JSON.parse(
            await readFile(join(reportsDir, 'base', fileName), 'utf8')
        ) as Result;

        return report.categories.performance.score ?? 0;
    } catch {
        return 0;
    }
}

test.describe('Lighthouse', () => {
    test.describe.configure({ timeout: 120_000 });

    let browser: Browser;
    let port: number;
    let server: SampleServer;

    test.beforeAll(async () => {
        server = await startSampleServer();
        port = await getFreePort();
        // The full Chromium in the new headless mode, as Lighthouse expects
        browser = await chromium.launch({
            channel: 'chromium',
            args: [`--remote-debugging-port=${port}`]
        });
    });

    test.afterAll(async () => {
        await browser?.close();
        await server?.close();
    });

    for (const demo of demos) {
        test(`${demo.path} ${demo.tag}`, async () => {
            const url = `${server.origin}/${demo.path}`;

            // Fail on a broken sample instead of auditing an error page
            const context = await browser.newContext();
            const page = await context.newPage();
            const pageErrors: string[] = [];
            const failedRequests: string[] = [];

            page.on('pageerror', error => pageErrors.push(error.message));
            page.on('response', response => {
                if (!response.ok()) {
                    failedRequests.push(`${response.status()} ${response.url()}`);
                }
            });

            await page.goto(url);

            expect(failedRequests, 'Failed requests').toEqual([]);
            expect(pageErrors, 'Errors on the page').toEqual([]);
            await expect(page.locator(demo.rendered).first()).toBeVisible();

            await context.close();

            const lhr = (await lighthouse(url, {
                port,
                logLevel: 'error',
                onlyCategories: ['performance']
            }, desktopConfig))?.lhr;

            expect(lhr, 'Lighthouse report').toBeDefined();
            expect(lhr.runtimeError, 'Lighthouse error').toBeUndefined();

            const score = lhr.categories.performance.score;
            const fileName = `${demo.path.replaceAll('/', '-')}.json`;

            await mkdir(join(reportsDir, run), { recursive: true });
            await writeFile(
                join(reportsDir, run, fileName),
                JSON.stringify(lhr)
            );

            const baseScore = await getBaseScore(fileName);

            expect(
                score + wiggleRoom,
                `Performance score decreased by more than ${wiggleRoom} (from ${baseScore} to ${score})`
            ).toBeGreaterThanOrEqual(baseScore);
        });
    }
});
