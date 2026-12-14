import { test, expect } from '~/fixtures.ts';

const cell = (row: number, column: string): string =>
    `tbody tr[data-row-index="${row}"] td[data-column-id="${column}"]`;

test.describe('Selecting cell ranges and columns', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/grid-pro/e2e/create-chart/');
        await page.waitForFunction(
            () => !!(window as any).Grid?.grids?.[0]?.viewport
        );
    });

    const getSelection = (page: any): Promise<any> => page.evaluate(
        () => (window as any).Grid.grids[0].cellSelection.getSelection()
    );

    test('Selects a range by dragging, and clears it on a click', async ({ page }) => {
        await page.locator(cell(0, 'sales')).hover();
        await page.mouse.down();
        await page.locator(cell(1, 'cost')).hover();
        await page.mouse.up();

        await expect.poll(() => getSelection(page)).toEqual({
            columns: ['sales', 'cost'],
            rows: [0, 1]
        });
        await expect(page.locator('td.hcg-cell-selected')).toHaveCount(4);

        await page.locator(cell(2, 'region')).click();

        await expect.poll(() => getSelection(page)).toBeUndefined();
        await expect(page.locator('td.hcg-cell-selected')).toHaveCount(0);
    });

    test('Extends a range with Shift and the arrow keys', async ({ page }) => {
        await page.locator(cell(0, 'region')).click();
        await page.keyboard.press('Shift+ArrowDown');
        await page.keyboard.press('Shift+ArrowRight');

        await expect.poll(() => getSelection(page)).toEqual({
            columns: ['region', 'sales'],
            rows: [0, 1]
        });

        await page.keyboard.press('Escape');

        await expect.poll(() => getSelection(page)).toBeUndefined();
    });

    test('Keeps the selected cells on their data when sorted', async ({ page }) => {
        await page.evaluate(() => (window as any).Grid.grids[0].cellSelection
            .selectRange(
                { rowIndex: 0, columnId: 'region' },
                { rowIndex: 1, columnId: 'sales' }
            ));
        await page.evaluate(() => (window as any).Grid.grids[0].viewport
            .getColumn('sales').sorting.setOrder('asc'));

        // South (10) and North (30) end up first and last
        await expect(
            page.locator('td.hcg-cell-selected[data-column-id="region"]')
        ).toHaveText(['South', 'North']);
    });

    test('Extends a range from its start row after sorting moved it', async ({ page }) => {
        await page.locator(cell(0, 'region')).click();
        await page.evaluate(() => (window as any).Grid.grids[0].viewport
            .getColumn('sales').sorting.setOrder('asc'));

        // North moved from the first row to the last
        await page.locator(cell(0, 'sales')).click({ modifiers: ['Shift'] });

        await expect.poll(() => getSelection(page)).toEqual({
            columns: ['region', 'sales'],
            rows: [1, 2, 0]
        });
    });

    test('Selects columns with Ctrl or Cmd on their headers, without sorting', async ({ page }) => {
        const sales = page.locator('th[data-column-id="sales"]');
        // The Grid reads the platform from the user agent, which can differ
        // from the host's, and a Mac host turns a real Ctrl-click into a
        // context-menu gesture. Dispatching the click avoids both.
        const isMac = await page.evaluate(
            () => navigator.userAgent.indexOf('Mac') !== -1
        );
        const modifierClick = { metaKey: isMac, ctrlKey: !isMac };

        await sales.dispatchEvent('click', modifierClick);
        await page.locator('th[data-column-id="cost"]')
            .dispatchEvent('click', modifierClick);

        await expect.poll(() => getSelection(page)).toEqual({
            columns: ['sales', 'cost'],
            rows: void 0
        });
        await expect(sales).toHaveClass(/hcg-column-selected/);
        await expect(page.locator('td.hcg-cell-selected')).toHaveCount(6);
        expect(await page.evaluate(() => (window as any).Grid.grids[0]
            .viewport.getColumn('sales').sorting.order)).toBeFalsy();

        await sales.dispatchEvent('click', modifierClick);

        await expect.poll(() => getSelection(page)).toEqual({
            columns: ['cost'],
            rows: void 0
        });
    });

    test('Charts the selected range from the cell context menu', async ({ page }) => {
        const menus = page.locator('.hcg-popup:not(.hcg-chart-popup)');

        await page.evaluate(() => (window as any).Grid.grids[0].cellSelection
            .selectRange(
                { rowIndex: 1, columnId: 'region' },
                { rowIndex: 2, columnId: 'cost' }
            ));
        await page.locator(cell(2, 'sales')).click({ button: 'right' });
        await menus.locator('.hcg-menu-item', {
            hasText: 'Column chart'
        }).first().click();

        const chart = await page.evaluate(() => {
            const chart = (window as any).Grid.grids[0].charting.popup.chart;
            return {
                names: chart.series.map((s: any) => s.name),
                categories: chart.xAxis[0].categories
            };
        });

        expect(chart.names).toEqual(['Sales', 'cost']);
        expect(chart.categories).toEqual(['South', 'East']);
    });

    test('Charts selected number columns against the first other column', async ({ page }) => {
        const menus = page.locator('.hcg-popup:not(.hcg-chart-popup)');

        await page.evaluate(() => (window as any).Grid.grids[0].cellSelection
            .selectColumns(['sales', 'cost']));
        await page.locator('th[data-column-id="sales"]')
            .click({ button: 'right' });

        const chartSelection = menus.locator('.hcg-menu-item').first();
        await expect(chartSelection).toHaveText('Chart selection');
        await chartSelection.click();

        // The date column is the first column not holding numbers
        await expect(
            menus.locator('.hcg-menu-item').filter({ hasText: / chart$/ })
        ).toHaveText(['Line chart', 'Area chart', 'Column chart']);
        await menus.locator('.hcg-menu-item', {
            hasText: 'Line chart'
        }).click();

        const chart = await page.evaluate(() => {
            const chart = (window as any).Grid.grids[0].charting.popup.chart;
            return {
                names: chart.series.map((s: any) => s.name),
                xAxisType: chart.xAxis[0].options.type
            };
        });

        expect(chart.names).toEqual(['Sales', 'cost']);
        expect(chart.xAxisType).toBe('datetime');
    });
});
