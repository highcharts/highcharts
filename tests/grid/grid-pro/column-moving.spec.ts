import { test, expect } from '~/fixtures.ts';
import type { Page } from '@playwright/test';

const PAGE = `
    <!DOCTYPE html>
    <html>
        <head>
            <script src="https://code.highcharts.com/grid/grid-pro.js"></script>
            <link rel="stylesheet" href="https://code.highcharts.com/grid/grid-pro.css"></link>
        </head>
        <body>
            <div id="container" style="width: 800px; height: 300px"></div>
        </body>
    </html>
`;

const DATA = {
    columns: {
        product: ['Apple', 'Pear'],
        weight: [100, 60],
        price: [1.5, 2.53]
    }
};

/** Renders a grid with the given options on top of the shared data. */
async function renderGrid(page: Page, options: unknown): Promise<void> {
    await page.setContent(PAGE, { waitUntil: 'networkidle' });
    await page.evaluate(async (gridOptions) => {
        await (window as any).Grid.grid(
            document.getElementById('container'),
            gridOptions,
            true
        );
    }, { data: DATA, ...(options as Record<string, unknown>) });
}

/** Returns the column ids in the order they are rendered in. */
async function renderedColumnIds(page: Page): Promise<(string | null)[]> {
    const cells = await page.locator(
        '#container tr[data-row-index="0"] [data-column-id]'
    ).all();

    return Promise.all(
        cells.map((cell) => cell.getAttribute('data-column-id'))
    );
}

/** Opens the header menu of a column and returns its items. */
async function openHeaderMenu(page: Page, columnId: string) {
    const headerCell = page.locator(
        `#container .hcg-header-cell[data-column-id="${columnId}"]`
    );

    // The toolbar icons only show up once the header cell is hovered.
    await headerCell.hover();
    await headerCell.locator('.hcg-header-cell-menu-icon button').click();
    await expect(page.locator('.hcg-popup')).toBeVisible();

    return page.locator('.hcg-menu-container .hcg-menu-item');
}

/** Picks an action out of the header menu of a column. */
async function runMenuAction(
    page: Page,
    columnId: string,
    label: string
): Promise<void> {
    await openHeaderMenu(page, columnId);
    await page.locator(
        `.hcg-menu-container .hcg-menu-item:has-text("${label}")`
    ).click();
}

test.describe('Column moving', () => {
    test('is off until the option turns it on', async ({ page }) => {
        await renderGrid(page, {});

        await expect(page.locator(
            '#container .hcg-header-cell[data-column-id="weight"] ' +
            '.hcg-header-cell-menu-icon'
        )).toHaveCount(0);
    });

    test('moves a column left and right', async ({ page }) => {
        await renderGrid(page, {
            columnDefaults: { moving: { enabled: true } }
        });

        expect(await renderedColumnIds(page))
            .toEqual(['product', 'weight', 'price']);

        await runMenuAction(page, 'weight', 'Move left');
        expect(await renderedColumnIds(page))
            .toEqual(['weight', 'product', 'price']);

        await runMenuAction(page, 'weight', 'Move right');
        expect(await renderedColumnIds(page))
            .toEqual(['product', 'weight', 'price']);
    });

    test('hands the focus back to the moved column', async ({ page }) => {
        await renderGrid(page, {
            columnDefaults: { moving: { enabled: true } }
        });

        await runMenuAction(page, 'weight', 'Move left');

        await expect(page.locator(
            '#container .hcg-header-cell[data-column-id="weight"]'
        )).toBeFocused();
    });

    test('writes the order into the header option', async ({ page }) => {
        await renderGrid(page, {
            columnDefaults: { moving: { enabled: true } }
        });

        await runMenuAction(page, 'price', 'Move left');

        expect(await page.evaluate(
            () => (window as any).Grid.grids[0].options.header
        )).toEqual(['product', 'price', 'weight']);
    });

    test('keeps a column that cannot move in place', async ({ page }) => {
        await renderGrid(page, {
            columnDefaults: { moving: { enabled: true } },
            columns: [{ id: 'product', moving: { enabled: false } }]
        });

        // The locked column is not given a header menu.
        await expect(page.locator(
            '#container .hcg-header-cell[data-column-id="product"] ' +
            '.hcg-header-cell-menu-icon'
        )).toHaveCount(0);

        // And its neighbour cannot pass it.
        await openHeaderMenu(page, 'weight');
        await expect(page.locator(
            '.hcg-menu-container .hcg-menu-item:has-text("Move left")'
        )).toBeDisabled();
        await page.keyboard.press('Escape');

        await runMenuAction(page, 'weight', 'Move right');
        expect(await renderedColumnIds(page))
            .toEqual(['product', 'price', 'weight']);
    });

    test('leaves the selection column out of it', async ({ page }) => {
        await renderGrid(page, {
            columnDefaults: { moving: { enabled: true } },
            rowSelection: {
                enabled: true,
                mode: 'multiple',
                checkbox: { enabled: true }
            }
        });

        await runMenuAction(page, 'price', 'Move left');

        // The order the user gets back holds their own columns only, and the
        // checkbox column stays where the feature puts it.
        expect(await page.evaluate(
            () => (window as any).Grid.grids[0].getOptions().header
        )).toEqual(['product', 'price', 'weight']);
        expect((await renderedColumnIds(page))[1]).toBe('product');
    });

    test('moves a column inside its header group only', async ({ page }) => {
        await renderGrid(page, {
            columnDefaults: { moving: { enabled: true } },
            header: [{
                format: 'Item',
                columns: [
                    { columnId: 'product' },
                    { columnId: 'weight' }
                ]
            }, 'price']
        });

        await runMenuAction(page, 'weight', 'Move left');
        expect(await renderedColumnIds(page))
            .toEqual(['weight', 'product', 'price']);

        // The last column of the group has nowhere left to go.
        await openHeaderMenu(page, 'product');
        await expect(page.locator(
            '.hcg-menu-container .hcg-menu-item:has-text("Move right")'
        )).toBeDisabled();
    });
});
