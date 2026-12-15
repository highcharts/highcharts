import { test, expect } from '~/fixtures.ts';

test.describe('Creating charts from Grid data', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/grid-pro/e2e/create-chart/');
        await page.waitForFunction(
            () => !!(window as any).Grid?.grids?.[0]?.viewport
        );
    });

    test('Recommends chart types from the column data types', async ({ page }) => {
        const recommendations = await page.evaluate(() => {
            const { charting } = (window as any).Grid.grids[0];
            return {
                datetime: charting.getRecommendations(['date', 'sales']),
                category: charting.getRecommendations(['region', 'sales']),
                categories: charting.getRecommendations(
                    ['region', 'sales', 'cost']
                ),
                numbers: charting.getRecommendations(['sales', 'cost']),
                // Bubble needs highcharts-more.js, which the page skips
                threeNumbers: charting.getRecommendations(
                    ['sales', 'cost', 'units']
                ),
                text: charting.getRecommendations(['region'])
            };
        });

        expect(recommendations.datetime[0]).toBe('line');
        expect(recommendations.category).toEqual(
            ['column', 'pie', 'bar', 'line']
        );
        expect(recommendations.categories).toEqual(
            ['column', 'stackedColumn', 'bar', 'line', 'area']
        );
        expect(recommendations.numbers[0]).toBe('scatter');
        expect(recommendations.threeNumbers).not.toContain('bubble');
        expect(recommendations.threeNumbers[0]).toBe('scatter');
        expect(recommendations.text).toEqual([]);
    });

    test('Charts the data as presented after sorting', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const grid = (window as any).Grid.grids[0];
            await grid.viewport.getColumn('sales').sorting.setOrder('desc');

            const chart = grid.charting.createChart({
                columns: ['region', 'sales'],
                renderTo: 'chart'
            });

            return {
                type: chart.series[0].type,
                name: chart.series[0].name,
                categories: chart.xAxis[0].categories,
                data: chart.series[0].points.map((p: any) => p.y)
            };
        });

        expect(result.type).toBe('column');
        expect(result.name).toBe('Sales');
        expect(result.categories).toEqual(['North', 'East', 'South']);
        expect(result.data).toEqual([30, 20, 10]);
    });

    test('Charts only the given rows, in the order presented', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const grid = (window as any).Grid.grids[0];
            await grid.viewport.getColumn('sales').sorting.setOrder('asc');

            const chart = grid.charting.createChart({
                columns: ['region', 'sales'],
                // Row ids default to the original row indexes
                rows: [0, 2],
                renderTo: 'chart'
            });

            return {
                categories: chart.xAxis[0].categories,
                data: chart.series[0].points.map((p: any) => p.y)
            };
        });

        expect(result.categories).toEqual(['East', 'North']);
        expect(result.data).toEqual([20, 30]);
    });

    test('Stacks columns and formats tooltips like the cells', async ({ page }) => {
        const result = await page.evaluate(() => {
            const chart = (window as any).Grid.grids[0].charting.createChart({
                columns: ['region', 'sales', 'cost'],
                type: 'stackedColumn',
                renderTo: 'chart'
            });

            chart.series[0].points[0].onMouseOver();

            return {
                types: chart.series.map((s: any) => s.type),
                stacking: chart.series[0].options.stacking,
                tooltip: chart.tooltip.label.text.element.textContent
            };
        });

        expect(result.types).toEqual(['column', 'column']);
        expect(result.stacking).toBe('normal');
        expect(result.tooltip).toContain('Sales: $30k');
    });

    test('Sorts time series by time', async ({ page }) => {
        const xValues = await page.evaluate(() => {
            const chart = (window as any).Grid.grids[0].charting.createChart({
                columns: ['date', 'sales'],
                renderTo: 'chart'
            });

            return chart.series[0].points.map((p: any) => p.x);
        });

        expect(xValues).toEqual([
            Date.UTC(2025, 0, 1),
            Date.UTC(2025, 1, 1),
            Date.UTC(2025, 2, 1)
        ]);
    });

    test('Opens the chart in a popup that destroys it on close', async ({ page }) => {
        await page.evaluate(() => {
            (window as any).Grid.grids[0].charting.createChart({
                columns: ['region', 'sales'],
                type: 'pie'
            });
        });

        const popup = page.locator('.hcg-chart-popup');
        await expect(popup.locator('.highcharts-series.highcharts-pie-series')).toBeVisible();

        // A Grid reflow keeps the popup open
        await page.evaluate(() => {
            (window as any).Grid.grids[0].charting.popup.reflow();
        });
        await expect(popup).toHaveCount(1);

        await page.keyboard.press('Escape');
        await expect(popup).toHaveCount(0);

        // The close button gets the focus and closes the popup
        await page.evaluate(() => {
            (window as any).Grid.grids[0].charting.createChart({
                columns: ['region', 'sales']
            });
        });

        const closeButton = popup.getByRole('button', { name: 'Close chart' });
        await expect(closeButton).toBeFocused();
        await closeButton.click();
        await expect(popup).toHaveCount(0);

        const charts = await page.evaluate(
            () => (window as any).Highcharts.charts.filter(Boolean).length
        );
        expect(charts).toBe(0);
    });

    test('Names series after headers that are not rendered', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const columns: Record<string, number[]> = {};
            for (let i = 0; i < 40; ++i) {
                columns['c' + i] = [i, i + 1];
            }

            const container = document.createElement('div');
            container.style.width = '300px';
            document.body.appendChild(container);

            const grid = await (window as any).Grid.grid(container, {
                data: { columns },
                columnDefaults: { width: 80 },
                columns: [{
                    id: 'c39',
                    header: { format: '<b>Last</b> column' }
                }],
                rendering: {
                    columns: { virtualization: true }
                }
            }, true);

            const chart = grid.charting.createChart({
                columns: ['c39'],
                renderTo: 'chart'
            });

            return {
                rendered: !!container.querySelector(
                    'th[data-column-id="c39"]'
                ),
                name: chart.series[0].name
            };
        });

        expect(result.rendered).toBe(false);
        expect(result.name).toBe('Last column');
    });

    test('Lets beforeChartCreate change or cancel the chart', async ({ page }) => {
        const result = await page.evaluate(async () => {
            const grid = (window as any).Grid.grids[0];

            await grid.update({
                events: {
                    beforeChartCreate: function (e: any): void {
                        if (e.chartType === 'pie') {
                            e.preventDefault();
                        }
                        e.chartOptions.title = { text: 'Custom' };
                    }
                }
            });

            const cancelled = grid.charting.createChart({
                columns: ['region', 'sales'],
                type: 'pie',
                renderTo: 'chart'
            });
            const chart = grid.charting.createChart({
                columns: ['region', 'sales'],
                renderTo: 'chart'
            });

            return {
                cancelled: cancelled === void 0,
                title: chart.title.textStr
            };
        });

        expect(result.cancelled).toBe(true);
        expect(result.title).toBe('Custom');
    });

    test('Creates charts from the cell and header context menus', async ({ page }) => {
        const menus = page.locator('.hcg-popup:not(.hcg-chart-popup)');
        const menuLabels = (): Promise<string[]> => menus.last()
            .locator('.hcg-menu-item').allInnerTexts()
            .then((labels): string[] => labels.map((l): string => l.trim()));
        const getChart = (): Promise<any> => page.evaluate(() => {
            const chart = (window as any).Grid.grids[0].charting.popup.chart;
            return {
                names: chart.series.map((s: any) => s.name),
                types: chart.series.map((s: any) => s.type),
                stacking: chart.series[0].options.stacking,
                categories: chart.xAxis[0].categories,
                points: chart.series[0].points.length
            };
        });

        // A text cell charts every numeric column, for the selected rows,
        // with the recommended types first. Charting is the only feature in
        // the menu, so its types are shown in place.
        await page.evaluate(() => {
            (window as any).Grid.grids[0].rowSelection.select([0, 2]);
        });
        await page.locator(
            'tbody tr[data-row-index="0"] td[data-column-id="region"]'
        ).click({ button: 'right' });

        expect(await menuLabels()).toEqual([
            'Column chart', 'Stacked column chart', 'Bar chart',
            'Line chart', 'Area chart'
        ]);
        await menus.locator('.hcg-menu-item', {
            hasText: 'Stacked column chart'
        }).click();

        let chart = await getChart();
        expect(chart.names).toEqual(['Sales', 'cost', 'units']);
        expect(chart.stacking).toBe('normal');
        expect(chart.categories).toEqual(['North', 'East']);

        // The header menu charts the column against the dimension, for all
        // rows once the selection is cleared.
        await page.keyboard.press('Escape');
        await page.evaluate(() => {
            (window as any).Grid.grids[0].rowSelection.clear();
        });
        await page.locator('th[data-column-id="sales"]')
            .click({ button: 'right' });
        await menus.locator('.hcg-menu-item', {
            hasText: 'Chart this column'
        }).hover();
        await expect(menus).toHaveCount(2);
        expect((await menuLabels())[0]).toBe('Line chart');
        await menus.last().locator('.hcg-menu-item', {
            hasText: 'Line chart'
        }).click();

        chart = await getChart();
        expect(chart.names).toEqual(['Sales']);
        expect(chart.types).toEqual(['line']);
        expect(chart.points).toBe(3);
    });
});

const cell = (row: number, column: string): string =>
    `tbody tr[data-row-index="${row}"] td[data-column-id="${column}"]`;

test.describe('Creating charts from selected cells and columns', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/grid-pro/e2e/create-chart/');
        await page.waitForFunction(
            () => !!(window as any).Grid?.grids?.[0]?.viewport
        );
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

test.describe('Live charts', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('/grid-pro/e2e/create-chart/');
        await page.waitForFunction(
            () => !!(window as any).Grid?.grids?.[0]?.viewport
        );
    });

    const getChart = (page: any): Promise<any> => page.evaluate(() => {
        const chart = (window as any).Highcharts.charts.filter(Boolean).pop();
        return {
            title: chart.title?.textStr,
            categories: chart.xAxis[0].categories,
            data: chart.series[0].points.map((p: any) => p.y)
        };
    });

    test('Follows sorting, and keeps the chart options', async ({ page }) => {
        await page.evaluate(() => (window as any).Grid.grids[0].charting
            .createChart({
                columns: ['region', 'sales'],
                type: 'column',
                renderTo: 'chart',
                chartOptions: { title: { text: 'Custom' } }
            }));

        expect(await getChart(page)).toEqual({
            title: 'Custom',
            categories: ['North', 'South', 'East'],
            data: [30, 10, 20]
        });

        await page.evaluate(() => (window as any).Grid.grids[0].viewport
            .getColumn('sales').sorting.setOrder('asc'));

        await expect.poll(() => getChart(page)).toEqual({
            title: 'Custom',
            categories: ['South', 'East', 'North'],
            data: [10, 20, 30]
        });
    });

    test('Follows filtering', async ({ page }) => {
        await page.evaluate(async () => {
            const grid = (window as any).Grid.grids[0];
            await grid.update({
                columnDefaults: { filtering: { enabled: true } }
            });
            grid.charting.createChart({
                columns: ['region', 'sales'],
                type: 'column',
                renderTo: 'chart'
            });
            await grid.viewport.getColumn('sales').filtering
                .set('15', 'greaterThan');
        });

        await expect.poll(async () => (await getChart(page)).categories)
            .toEqual(['North', 'East']);
        expect((await getChart(page)).data).toEqual([30, 20]);
    });

    test('Follows cell edits when not sorted or filtered', async ({ page }) => {
        await page.evaluate(async () => {
            const grid = (window as any).Grid.grids[0];
            grid.charting.createChart({
                columns: ['region', 'sales'],
                type: 'column',
                renderTo: 'chart'
            });
            await grid.viewport.rows[1].cells
                .find((c: any) => c.column.id === 'sales')
                .setValue(50, true);
        });

        await expect.poll(async () => (await getChart(page)).data)
            .toEqual([30, 50, 20]);
    });

    test('Keeps a snapshot when live is off', async ({ page }) => {
        await page.evaluate(async () => {
            const grid = (window as any).Grid.grids[0];
            grid.charting.createChart({
                columns: ['region', 'sales'],
                type: 'column',
                renderTo: 'chart',
                live: false
            });
            await grid.viewport.getColumn('sales').sorting.setOrder('asc');
        });

        expect((await getChart(page)).categories)
            .toEqual(['North', 'South', 'East']);
    });

    test('Follows the row selection when charting the selected rows', async ({ page }) => {
        await page.evaluate(() => {
            const grid = (window as any).Grid.grids[0];
            grid.rowSelection.select([0, 1]);
            grid.charting.createChart({
                columns: ['region', 'sales'],
                type: 'column',
                renderTo: 'chart',
                rows: 'selected'
            });
        });

        expect((await getChart(page)).categories).toEqual(['North', 'South']);

        await page.evaluate(() => (window as any).Grid.grids[0].rowSelection
            .select(2));
        await expect.poll(async () => (await getChart(page)).categories)
            .toEqual(['North', 'South', 'East']);

        await page.evaluate(() => (window as any).Grid.grids[0].rowSelection
            .deselect([0, 2]));
        await expect.poll(async () => (await getChart(page)).categories)
            .toEqual(['South']);

        // No selected rows charts every row
        await page.evaluate(() => (window as any).Grid.grids[0].rowSelection
            .clear());
        await expect.poll(async () => (await getChart(page)).categories)
            .toEqual(['North', 'South', 'East']);
    });

    test('Keeps the given row ids whatever rows are selected', async ({ page }) => {
        await page.evaluate(() => {
            const grid = (window as any).Grid.grids[0];
            grid.charting.createChart({
                columns: ['region', 'sales'],
                type: 'column',
                renderTo: 'chart',
                rows: [0, 1]
            });
            grid.rowSelection.select(2);
        });

        expect((await getChart(page)).categories).toEqual(['North', 'South']);
    });

    test('Charts from the menu follow the ticked rows', async ({ page }) => {
        const menus = page.locator('.hcg-popup:not(.hcg-chart-popup)');

        await page.evaluate(() => (window as any).Grid.grids[0].rowSelection
            .select([0, 1]));
        await page.locator('th[data-column-id="sales"]')
            .click({ button: 'right' });
        await menus.locator('.hcg-menu-item', { hasText: 'Chart this column' })
            .click();
        await menus.locator('.hcg-menu-item', { hasText: 'Column chart' })
            .first().click();

        // Charted against the date column, in time order
        expect((await getChart(page)).data).toEqual([10, 30]);

        await page.evaluate(() => (window as any).Grid.grids[0].rowSelection
            .select(2));
        await expect.poll(async () => (await getChart(page)).data)
            .toEqual([10, 20, 30]);
    });

    test('Stops following once the popup chart is closed', async ({ page }) => {
        const errors: Array<Error> = [];
        page.on('pageerror', (error: Error) => errors.push(error));

        await page.evaluate(async () => {
            const grid = (window as any).Grid.grids[0];
            grid.charting.createChart({ columns: ['region', 'sales'] });
            grid.charting.popup.hide();
            await grid.viewport.getColumn('sales').sorting.setOrder('asc');
        });

        expect(errors).toEqual([]);
    });
});
