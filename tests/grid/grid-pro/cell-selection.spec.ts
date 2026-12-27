import { test, expect } from '~/fixtures.ts';

const cell = (row: number, column: string): string =>
    `tbody tr[data-row-index="${row}"] td[data-column-id="${column}"]`;

test.describe('Selecting cell ranges and columns', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/grid-pro/e2e/cell-selection/');
        await page.waitForFunction(() => !!window.Grid?.grids?.[0]?.viewport);
    });

    const getSelection = (page: any): Promise<any> => page.evaluate(
        () => (window as any).Grid.grids[0].cellSelection.getSelection()
    );

    test('Selects a range by dragging, and clears it on a click', async ({ page }) => {
        const changes = await page.evaluateHandle(async () => {
            const grid = (window as any).Grid.grids[0];
            const events: unknown[] = [];
            await grid.update({
                events: {
                    afterCellSelectionChange(e: { selection?: unknown }) {
                        events.push([this === grid, e.selection]);
                    }
                }
            });
            return events;
        });

        await page.locator(cell(0, 'sales')).hover();
        await page.mouse.down();
        await page.locator(cell(1, 'cost')).hover();
        await page.mouse.up();

        const range = {
            columns: ['sales', 'cost'],
            rows: [0, 1]
        };
        await expect.poll(() => getSelection(page)).toEqual(range);
        await expect(page.locator('td.hcg-cell-selected')).toHaveCount(4);

        await page.locator(cell(2, 'region')).click();

        await expect.poll(() => getSelection(page)).toBeUndefined();
        await expect(page.locator('td.hcg-cell-selected')).toHaveCount(0);
        expect(await changes.jsonValue()).toEqual([
            [true, range], [true, void 0]
        ]);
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
});
