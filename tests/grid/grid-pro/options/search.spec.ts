import { test, expect } from '~/fixtures.ts';

test.describe('Search', () => {
    test.beforeEach(async ({ page }) => {
        await page.setContent(`
            <!DOCTYPE html>
            <html>
                <head>
                    <script src="https://code.highcharts.com/grid/grid-pro.js"></script>
                    <link rel="stylesheet" href="https://code.highcharts.com/grid/grid-pro.css">
                </head>
                <body>
                    <div id="container"></div>
                </body>
            </html>
        `, { waitUntil: 'networkidle' });

        await page.evaluate(async (): Promise<void> => {
            (window as any).grid = await (window as any).Grid.grid('container', {
                caption: { text: 'Employees' },
                data: {
                    columns: {
                        name: [
                            'John Smith', 'Anna Nowak', 'Ola Nordmann',
                            'John Berg', 'Kari Hansen', 'Emma Larsen'
                        ],
                        city: [
                            'Oslo', 'Warsaw', 'Bergen',
                            'Bergen', 'Oslo', 'Oslo'
                        ],
                        salary: [52000, 61000, 48000, 67000, 51000, 63000]
                    }
                },
                search: {
                    enabled: true,
                    value: 'john oslo'
                }
            }, true);
        });
    });

    const names = 'tbody td[data-column-id="name"]';
    const input = '.hcg-caption + input.hcg-search';

    test('matches each term in any column', async ({ page }) => {
        await expect(page.locator(names)).toHaveText(['John Smith']);
        await expect(page.locator(input)).toHaveValue('john oslo');
    });

    test('applies the typed value without re-rendering', async ({
        page
    }) => {
        await page.evaluate((): void => {
            const grid = (window as any).grid;

            grid.prevTableElement = grid.tableElement;
            grid.prevSearchInput = grid.searchInput;
        });
        await page.locator(input).fill('BERGEN');

        await expect(page.locator(names)).toHaveText([
            'Ola Nordmann', 'John Berg'
        ]);
        expect(
            await page.evaluate((): unknown[] => {
                const grid = (window as any).grid;

                return [
                    grid.getOptions().search.value,
                    grid.tableElement === grid.prevTableElement,
                    grid.searchInput === grid.prevSearchInput
                ];
            }),
            'The value should be exported, the table and input kept.'
        ).toEqual(['BERGEN', true, true]);
    });

    test('applies the typed value once typing stops', async ({ page }) => {
        await page.clock.install();
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({ search: { debounce: 1000 } });
        });
        await page.clock.pauseAt(Date.now() + 1000);
        await page.locator(input).fill('bergen');
        await page.clock.runFor(999);

        expect(
            await page.evaluate((): unknown =>
                (window as any).grid.options.search.value
            ),
            'The value should not be applied before the delay.'
        ).toBe('john oslo');

        await page.clock.runFor(1);
        await page.clock.resume();
        await expect(page.locator(names)).toHaveText([
            'Ola Nordmann', 'John Berg'
        ]);
    });

    test('skips the values shorter than minLength', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                search: { debounce: 10000, minLength: 3 }
            });
        });
        await page.locator(input).fill('be');

        await expect(
            page.locator(names),
            'A too short value clears the search without the delay.'
        ).toHaveCount(6);
        await expect(
            page.locator('#container [aria-live="polite"]')
        ).toHaveText('Search cleared. 6 results found.');

        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({ search: { value: 'berg' } });
        });

        await expect(page.locator(names)).toHaveText([
            'Ola Nordmann', 'John Berg'
        ]);
    });

    test('announces the number of found rows', async ({ page }) => {
        const announcer = page.locator('#container [aria-live="polite"]');

        await page.locator(input).fill('bergen');
        await expect(announcer).toHaveText(
            'Search applied for bergen. 2 results found.'
        );

        await page.locator(input).fill('');
        await expect(announcer).toHaveText(
            'Search cleared. 6 results found.'
        );
    });

    test('syncs the input with the updated value', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({ search: { value: 'kari' } });
        });

        await expect(page.locator(names)).toHaveText(['Kari Hansen']);
        await expect(page.locator(input)).toHaveValue('kari');

        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({ search: { value: '' } });
        });

        await expect(page.locator(names)).toHaveCount(6);
        await expect(page.locator(input)).toHaveValue('');
    });

    test('combines with the column and global filters using and', async ({
        page
    }) => {
        await page.evaluate(async (): Promise<void> => {
            const grid = (window as any).grid;

            await grid.update({
                search: { value: 'oslo' },
                filtering: {
                    rules: [{
                        columnId: 'salary',
                        operator: 'greaterThan',
                        value: 51000
                    }]
                }
            });
            await grid.updateColumn('name', {
                filtering: {
                    rule: { operator: 'beginsWith', value: 'J' }
                }
            });
        });

        await expect(page.locator(names)).toHaveText(['John Smith']);
    });

    test('searches the given columns only', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                search: { value: 'berg', columns: ['name'] }
            });
        });

        await expect(page.locator(names)).toHaveText(['John Berg']);
    });

    test('builds the rules with getRules', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            const win = window as any;

            await win.grid.update({
                search: {
                    value: ' berg ',
                    getRules: function (
                        this: unknown,
                        text: string,
                        columnIds: string[]
                    ): unknown {
                        win.rulesArgs = [this === win.grid, text, columnIds];

                        return {
                            logic: 'or',
                            rules: [{
                                columnId: 'name',
                                operator: 'endsWith',
                                value: text
                            }, {
                                logic: 'and',
                                rules: [{
                                    columnId: 'city',
                                    operator: 'equals',
                                    value: 'Oslo'
                                }, {
                                    columnId: 'salary',
                                    operator: 'greaterThan',
                                    value: 60000
                                }]
                            }]
                        };
                    }
                }
            });
        });

        await expect(page.locator(names)).toHaveText([
            'John Berg', 'Emma Larsen'
        ]);
        expect(
            await page.evaluate((): unknown => (window as any).rulesArgs),
            'The callback should get the grid, the trimmed text and the ' +
                'default columns.'
        ).toEqual([true, 'berg', ['name', 'city', 'salary']]);

        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                search: { getRules: (): undefined => void 0 }
            });
        });

        await expect(
            page.locator(names),
            'An updated callback returning no rules should not filter the rows.'
        ).toHaveCount(6);
    });

    test('skips the disabled columns', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                search: { value: 'berg' },
                columns: [{ id: 'city', enabled: false }]
            });
        });

        await expect(page.locator(names)).toHaveText(['John Berg']);
    });

    test('skips the columns not displayed by default', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                data: { autogenerateColumns: false },
                search: { value: '67000' },
                columns: [{ id: 'name' }, { id: 'city' }]
            }, true, true);
        });

        await expect(
            page.locator(names),
            'The salary column is not displayed, so it is not searched.'
        ).toHaveCount(0);

        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                search: { columns: ['salary'] }
            });
        });

        await expect(page.locator(names)).toHaveText(['John Berg']);
    });

    test('skips the datetime columns by default', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                search: { value: '67000' },
                columns: [{ id: 'salary', dataType: 'datetime' }]
            });
        });

        await expect(
            page.locator(names),
            'A datetime column is not searched by default.'
        ).toHaveCount(0);
    });

    test('searches the values of the row groups', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                rowGrouping: { enabled: true, groupBy: ['city'] },
                search: { value: 'bergen' }
            });
        });

        await expect(
            page.locator('tbody .hcg-row'),
            'Only the Bergen group should be left.'
        ).toHaveCount(1);

        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                search: { columns: ['city'] }
            });
        });

        await expect(
            page.locator('tbody .hcg-row'),
            'The hidden groupBy column can be searched explicitly.'
        ).toHaveCount(1);
    });

    test('maps the columns to their data columns', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                data: { autogenerateColumns: false },
                search: { value: 'oslo' },
                columns: [
                    { id: 'name' },
                    { id: 'town', dataId: 'city', enabled: false }
                ]
            }, true, true);
        });

        await expect(
            page.locator(names),
            'The disabled town column is not searched.'
        ).toHaveCount(0);

        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                search: { value: 'warsaw', columns: ['town'] },
                columns: [{ id: 'town', enabled: true }]
            });
        });

        await expect(page.locator(names)).toHaveText(['Anna Nowak']);
    });

    test('renders before the top pagination', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({
                pagination: { enabled: true, position: 'top' }
            });
        });

        await expect(
            page.locator(input + ' + .hcg-pagination')
        ).toHaveCount(1);
        await expect(page.locator(input)).toHaveValue('john oslo');
    });

    test('sends the search text to the remote server', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            const win = window as any;
            const data = ['John Smith', 'Anna Nowak', 'John Berg'];

            await win.grid.update({
                data: {
                    providerType: 'remote',
                    fetchCallback: (query: { search?: string }): unknown => {
                        const text = (query.search || '').toLowerCase();
                        const name = data.filter((value): boolean =>
                            value.toLowerCase().includes(text)
                        );

                        win.lastSearch = query.search;

                        return {
                            columns: { name },
                            totalRowCount: name.length
                        };
                    }
                },
                search: { value: '' }
            });
        });
        await page.locator(input).fill(' John ');

        await expect(page.locator(names)).toHaveText([
            'John Smith', 'John Berg'
        ]);
        expect(
            await page.evaluate((): unknown => (window as any).lastSearch),
            'The server should get the trimmed search text.'
        ).toBe('John');
        await expect(
            page.locator('#container [aria-live="polite"]')
        ).toHaveText('Search applied for John. 2 results found.');

        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({ search: { minLength: 5 } });
        });

        await expect(
            page.locator(names),
            'A search shorter than minLength should not reach the server.'
        ).toHaveCount(3);
    });

    test('filters without the input when disabled', async ({ page }) => {
        await page.evaluate(async (): Promise<void> => {
            await (window as any).grid.update({ search: { enabled: false } });
        });

        await expect(page.locator('.hcg-search')).toHaveCount(0);
        await expect(page.locator(names)).toHaveText(['John Smith']);
    });
});
