import { test, expect } from '~/fixtures.ts';
import type { Page } from '@playwright/test';

const skuInput = '.hcg-header-cell[data-column-id="sku"] input';
const numInput = '.hcg-header-cell[data-column-id="stock"] input';
const skuSelect = '.hcg-header-cell[data-column-id="sku"] select';

test.describe('Grid Pro - filtering validation rules', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/grid-pro/e2e/cell-editing', {
            waitUntil: 'networkidle'
        });
        await page.waitForFunction(() => (window as any).Grid?.grids?.length);
    });

    async function createGrid(
        page: Page,
        filtering: Record<string, unknown>,
        columnDefaultsFiltering: Record<string, unknown> = {}
    ): Promise<void> {
        await page.evaluate(async ({ filtering, columnDefaultsFiltering }) => {
            const win = window as any;
            win.Grid.grids.forEach((g: any): void => g?.destroy());
            win.grid = await win.Grid.grid('container', {
                data: {
                    columns: {
                        sku: ['ABC-101', 'ABC-102', 'DEF-201', 'XYZ-301'],
                        stock: [120, 40, 5, 200]
                    }
                },
                columnDefaults: {
                    filtering: {
                        enabled: true,
                        inline: true,
                        ...columnDefaultsFiltering
                    }
                },
                columns: [{
                    id: 'sku',
                    filtering
                }, {
                    id: 'stock',
                    dataType: 'number'
                }]
            }, true);
        }, { filtering, columnDefaultsFiltering });
    }

    const getRule = (page: Page, columnId = 'sku'): Promise<unknown> =>
        page.evaluate((columnId): unknown =>
            (window as any).grid.viewport.getColumn(columnId).options
                .filtering.rule?.value,
        columnId
        );

    const getRowCount = (page: Page): Promise<number> => page.evaluate(
        (): number => (window as any).grid.dataProvider.getRowCount()
    );

    test('Filters only when the input passes the rules', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            const win = window as any;
            win.Grid.grids.forEach((g: any): void => g?.destroy());
            win.grid = await win.Grid.grid('container', {
                data: {
                    columns: {
                        sku: ['ABC-101', 'ABC-102', 'DEF-201', 'XYZ-301']
                    }
                },
                columnDefaults: {
                    filtering: { enabled: true, inline: true }
                },
                columns: [{
                    id: 'sku',
                    filtering: {
                        validationRules: [{
                            validate: (
                                { rawValue }: { rawValue: string }
                            ): boolean => /^[A-Z]{3}-\d{3}$/.test(rawValue)
                        }]
                    }
                }]
            }, true);
        });

        const input = page.locator(skuInput);

        // Invalid input is not applied and is marked invalid.
        await input.fill('ABC');
        await input.dispatchEvent('keyup');
        await expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(await getRule(page)).toBeUndefined();
        expect(await getRowCount(page)).toBe(4);

        // Valid input is applied.
        await input.fill('ABC-101');
        await input.dispatchEvent('keyup');
        await expect.poll(() => getRule(page)).toBe('ABC-101');
        await expect.poll(() => getRowCount(page)).toBe(1);
        await expect(input).not.toHaveAttribute('aria-invalid');

        // Failing again clears the filter, like minLength.
        await input.fill('ABC-10');
        await input.dispatchEvent('keyup');
        await expect.poll(() => getRule(page)).toBe('');
        await expect.poll(() => getRowCount(page)).toBe(4);
        await expect(input).toHaveAttribute('aria-invalid', 'true');

        // Empty input is not invalid.
        await input.fill('');
        await input.dispatchEvent('keyup');
        await expect(input).not.toHaveAttribute('aria-invalid');

        // Operators without a value skip the rules.
        await input.fill('ABC');
        await input.dispatchEvent('keyup');
        await page.locator(skuSelect).selectOption('notEmpty');
        await expect.poll(() => getRowCount(page)).toBe(4);
        await expect.poll(() => page.evaluate((): unknown =>
            (window as any).grid.viewport.getColumn('sku').options
                .filtering.rule?.operator
        )).toBe('notEmpty');
    });

    test('Passes column, parsed value and operator to callbacks', async ({
        page
    }) => {
        await page.evaluate(async (): Promise<void> => {
            const win = window as any;
            win.Grid.grids.forEach((g: any): void => g?.destroy());
            win.calls = [];
            win.grid = await win.Grid.grid('container', {
                data: {
                    columns: { stock: [120, 40, 5, 200] }
                },
                columnDefaults: {
                    filtering: { enabled: true, inline: true }
                },
                columns: [{
                    id: 'stock',
                    dataType: 'number',
                    filtering: {
                        validationRules: [{
                            validate: function (
                                this: any,
                                content: any
                            ): boolean {
                                win.calls.push({
                                    columnId: this.id,
                                    ...content
                                });
                                return content.value < 100;
                            }
                        }]
                    }
                }]
            }, true);
        });

        const input = page.locator(numInput);
        await input.fill('50');
        await input.dispatchEvent('keyup');
        await expect.poll(() => getRule(page, 'stock')).toBe(50);

        const call = await page.evaluate((): unknown =>
            (window as any).calls.at(-1)
        );
        expect(call).toEqual({
            columnId: 'stock',
            value: 50,
            rawValue: '50',
            operator: 'equals'
        });

        await input.fill('500');
        await input.dispatchEvent('keyup');
        await expect.poll(() => getRule(page, 'stock')).toBe('');
    });

    test('Column rules override defaults, built-in keys work', async ({
        page
    }) => {
        // Defaults reject everything; the column only requires a number.
        await page.evaluate(async (): Promise<void> => {
            const win = window as any;
            win.Grid.grids.forEach((g: any): void => g?.destroy());
            win.grid = await win.Grid.grid('container', {
                data: {
                    columns: {
                        sku: ['101', '102', 'DEF-201', 'XYZ-301']
                    }
                },
                columnDefaults: {
                    filtering: {
                        enabled: true,
                        inline: true,
                        validationRules: [{ validate: (): boolean => false }]
                    }
                },
                columns: [{
                    id: 'sku',
                    dataType: 'string',
                    filtering: {
                        // `unique` is cell-bound, so it is skipped.
                        validationRules: ['number', 'unique']
                    }
                }]
            }, true);
        });

        const input = page.locator(skuInput);
        await input.fill('DEF');
        await input.dispatchEvent('keyup');
        await expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(await getRule(page)).toBeUndefined();

        await input.fill('101');
        await input.dispatchEvent('keyup');
        await expect.poll(() => getRule(page)).toBe('101');
        await expect(input).not.toHaveAttribute('aria-invalid');
    });

    test('Works with debounce and minLength; API is not validated', async ({
        page
    }) => {
        await createGrid(page, {
            debounce: 300,
            minLength: 3
        }, {
            validationRules: ['number']
        });

        const input = page.locator(skuInput);
        const getPendingTimer = (): Promise<unknown> => page.evaluate(
            (): unknown => (window as any).grid.viewport.getColumn('sku')
                .filtering.debounceTimer
        );

        // Too short: not marked invalid, nothing scheduled.
        await input.fill('AB');
        await input.dispatchEvent('keyup');
        await expect(input).not.toHaveAttribute('aria-invalid');
        expect(await getPendingTimer()).toBeUndefined();

        // Long enough but invalid: nothing scheduled, marked invalid.
        await input.fill('ABC');
        await input.dispatchEvent('keyup');
        await expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(await getPendingTimer()).toBeUndefined();

        // Programmatic filters skip the rules and reset the invalid state.
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.viewport.getColumn('sku').filtering
                .set('ABC-101', 'equals');
        });
        await expect(input).not.toHaveAttribute('aria-invalid');
        await expect.poll(() => getRule(page)).toBe('ABC-101');
        await expect.poll(() => getRowCount(page)).toBe(1);
    });
});
