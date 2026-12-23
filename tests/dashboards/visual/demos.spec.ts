import type { Page } from '@playwright/test';
import { test, expect } from '~/fixtures.ts';

// Desktop and phone screen sizes
const desktop = { width: 1000, height: 700 };
const portrait = { width: 400, height: 800 };
const landscape = { width: 800, height: 400 };

test.use({ viewport: desktop });

/**
 * Waits until the first board has mounted its components and their charts
 * have finished animating.
 */
async function waitForBoardRendered(page: Page): Promise<void> {
    await page.waitForFunction(() => {
        const board = (window as any).Dashboards?.boards?.[0];

        return !!board &&
            board.mountedComponents.length ===
                board.options.components.length &&
            board.mountedComponents.every(({ component }: any) => (
                component.type !== 'Highcharts' ||
                component.chart?.series.every((series: any) => (
                    series.hasRendered && series.finishedAnimating
                ))
            ));
    });
}

test.describe('Dashboards climate demo visual tests', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/dashboards/demo/climate');
        await waitForBoardRendered(page);
        await expect(page.locator(
            'g.highcharts-markers.highcharts-series-1.highcharts-mappoint-series > .highcharts-point'
        )).toHaveCount(6, { timeout: 10000 });
    });

    test('Climate demo', async ({ page }) => {
        await expect(page.locator('#demo-content'))
            .toHaveScreenshot('dashboard-climate-loaded.png');
    });

    test('edit mode', async ({ page }) => {
        await page.locator('.highcharts-dashboards-edit-context-menu-btn')
            .click();
        await page.locator('.highcharts-dashboards-edit-toggle-slider')
            .first()
            .click();
        await page.locator('.highcharts-dashboards-component').first().click();
        await expect(page.locator('#demo-content'))
            .toHaveScreenshot('dashboard-climate-edit-mode.png');
    });

    test('small screen vertical', async ({ page }) => {
        await page.setViewportSize(portrait);
        await expect(page.locator('#demo-content'))
            .toHaveScreenshot('dashboard-climate-mobile-vertical.png');
    });

    test('small screen horizontal', async ({ page }) => {
        await page.setViewportSize(landscape);
        await expect(page.locator('#demo-content'))
            .toHaveScreenshot('dashboard-climate-mobile-horizontal.png');
    });
});

test.describe('Test the rest', () => {
    const demos = [
        '/dashboards/demo/minimal'
    ];

    for (const demo of demos) {
        const name = demo.replace('/', '').replace(/\//gu, '-');

        test.describe(demo, () => {
            test.beforeEach(async ({ page }) => {
                await page.goto(demo);
                await waitForBoardRendered(page);
            });

            test('visually comparison after load', async ({ page }) => {
                await expect(page.locator('#demo-content'))
                    .toHaveScreenshot(`${name}-loaded.png`);
            });

            test('small screen vertical', async ({ page }) => {
                await page.setViewportSize(portrait);
                await expect(page.locator('#demo-content'))
                    .toHaveScreenshot(`${name}-mobile-vertical.png`);
            });

            test('small screen horizontal', async ({ page }) => {
                await page.setViewportSize(landscape);
                await expect(page.locator('#demo-content'))
                    .toHaveScreenshot(`${name}-mobile-horizontal.png`);
            });
        });
    }
});
