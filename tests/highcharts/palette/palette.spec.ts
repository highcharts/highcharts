import { createChart, expect, test } from '~/fixtures';

test.describe('global and specific palette', () => {
    test('Inheriting the scheme through a shadow root', async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'light' });
        await page.setContent('<div id="wrapper" class="highcharts-dark"></div>');
        await page.addScriptTag({
            url: 'https://code.highcharts.com/highcharts.js'
        });

        const chart = await page.evaluateHandle(() => {
            const host = document.createElement('div');
            document.getElementById('wrapper').appendChild(host);
            const shadow = host.attachShadow({ mode: 'open' });
            const container = document.createElement('div');
            shadow.appendChild(container);
            return Highcharts.chart(container, {
                series: [{ type: 'line', data: [1, 3, 2] }]
            });
        });
        const background = page.locator('.highcharts-background');
        await expect(page.locator('head style')).toHaveCount(1);
        await expect(
            page.locator('head style.highcharts-palette')
        ).toHaveCount(1);
        await expect(background).toHaveCSS('fill', 'rgb(20, 20, 20)');

        await page.emulateMedia({ colorScheme: 'dark' });
        await page.locator('#wrapper').evaluate(el => {
            el.className = 'highcharts-light';
        });
        await expect(background).toHaveCSS('fill', 'rgb(255, 255, 255)');

        await page.locator('#wrapper').evaluate(el => {
            el.className = 'highcharts-dark';
        });
        await expect(background).toHaveCSS('fill', 'rgb(20, 20, 20)');

        await chart.evaluate(chart => {
            chart.update({ palette: { colorScheme: 'light' } });
        });
        await expect(background).toHaveCSS('fill', 'rgb(255, 255, 255)');

        await chart.evaluate(chart => {
            chart.update({ palette: { colorScheme: 'light dark' } });
        });
        await expect(background).toHaveCSS('fill', 'rgb(20, 20, 20)');

        await page.locator('#wrapper').evaluate(el => {
            el.className = '';
        });
        await page.emulateMedia({ colorScheme: 'light' });
        await expect(background).toHaveCSS('fill', 'rgb(255, 255, 255)');
        await page.emulateMedia({ colorScheme: 'dark' });
        await expect(background).toHaveCSS('fill', 'rgb(20, 20, 20)');
    });

    test('Styled mode inherits the scheme through a shadow root', async ({
        page
    }) => {
        await page.emulateMedia({ colorScheme: 'light' });
        await createChart(page, { chart: { styledMode: true } });
        const stylesheet = await page.addStyleTag({
            url: 'https://code.highcharts.com/css/highcharts.css'
        });
        await stylesheet.evaluate(style => {
            const host = document.createElement('div');
            host.id = 'styled-host';
            host.className = 'highcharts-dark';
            document.body.appendChild(host);
            const shadow = host.attachShadow({ mode: 'open' });
            shadow.appendChild(style.cloneNode(true));
            const container = document.createElement('div');
            shadow.appendChild(container);
            Highcharts.chart(container, { chart: { styledMode: true } });
        });

        const background = page.locator('#styled-host .highcharts-background');
        await expect(background).toHaveCSS('fill', 'rgb(20, 20, 20)');

        await page.emulateMedia({ colorScheme: 'dark' });
        await page.locator('#styled-host').evaluate(el => {
            el.className = 'highcharts-light';
        });
        await expect(background).toHaveCSS('fill', 'rgb(255, 255, 255)');
    });

    test('Creating a specific palette first', async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'light' });
        const specific = await createChart(page, {
            chart: { className: 'specific-first' },
            palette: { light: { backgroundColor: '#88ffff' } }
        });
        await expect(page.locator(
            '.specific-first .highcharts-background'
        )).toHaveCSS('fill', 'rgb(136, 255, 255)');

        await page.evaluate(() => {
            const container = document.createElement('div');
            document.body.appendChild(container);
            Highcharts.chart(container, {
                chart: { className: 'global-second' }
            });
        });
        const globalBackground = page.locator(
            '.global-second .highcharts-background'
        );
        await expect(globalBackground).toHaveCSS('fill', 'rgb(255, 255, 255)');
        await expect(
            page.locator('head style.highcharts-palette')
        ).toHaveCount(1);

        await specific.evaluate(chart => {
            chart.update({ palette: { light: { backgroundColor: '#ff0000' } } });
        });
        await expect(page.locator(
            '.specific-first .highcharts-background'
        )).toHaveCSS('fill', 'rgb(255, 0, 0)');
        await expect(globalBackground).toHaveCSS('fill', 'rgb(255, 255, 255)');
    });

    test('Global and specific palette test', async ({ page }) => {

        // Chart with global palette
        await createChart(
            page,
            {
                chart: {
                    className: 'global-palette-chart'
                },
                series: [{
                    type: 'column',
                    data: [1, 3, 2, 4],
                    colorByPoint: true
                }]
            }
        );

        // Assert that the chart SVG does not have an own style tag
        expect(
            await page
                .locator('.global-palette-chart')
                .locator('style.highcharts-palette')
                .count()
        ).toBe(0);

        // Add a new container div to the page. Add the chart with specific
        // palette to this container.
        await page.evaluate((): void => {
            const div = document.createElement('div');
            document.body.appendChild(div);

            Highcharts.chart(div, {
                chart: {
                    className: 'specific-palette-chart'
                },
                series: [{
                    type: 'column',
                    data: [1, 3, 2, 4],
                    colorByPoint: true
                }],
                palette: {
                    light: {
                        backgroundColor: '#88ffff',
                        neutralColor: '#eeeeee',
                    }
                }
            });
        });

        const getBackgroundColor = async (
            className: string
        ): Promise<string> => {
            const [bgColorVar, bgColorComputed] = await page.locator(
                `.${className} .highcharts-background`
            )
                .evaluate((el): [string, string] => {
                    return [
                        el.getAttribute('fill') || '',
                        getComputedStyle(el).getPropertyValue('fill') || ''
                    ];
                });
            expect(bgColorVar).toBe('var(--highcharts-background-color)');
            return bgColorComputed;
        };

        // Check that the computed style is #ffffff (light mode)
        expect(await getBackgroundColor('global-palette-chart'))
            .toBe('rgb(255, 255, 255)');

        // Check that the computed style is #88ffff (light mode)
        expect(await getBackgroundColor('specific-palette-chart'))
            .toBe('rgb(136, 255, 255)');

        //--- Set global dark mode
        await page.evaluate((): void => {
            document.body.classList.add('highcharts-dark');
        });

        // Check that the computed style is #141414 (dark mode)
        expect(await getBackgroundColor('global-palette-chart'))
            .toBe('rgb(20, 20, 20)');

        // Check that the computed style is also #141414 (dark mode)
        expect(await getBackgroundColor('specific-palette-chart'))
            .toBe('rgb(20, 20, 20)');

        //--- Set specific dark mode
        await page.evaluate((): void => {
            document.body.classList.remove('highcharts-dark');
            document.querySelector(
                '.specific-palette-chart'
            )?.parentElement.classList.add('highcharts-dark');
        });

        // The global chart should now be back to light mode
        expect(await getBackgroundColor('global-palette-chart'))
            .toBe('rgb(255, 255, 255)');

        // The specific chart should be in dark mode
        expect(await getBackgroundColor('specific-palette-chart'))
            .toBe('rgb(20, 20, 20)');

        //--- Reset class names, then set `palette.colorScheme` to dark
        await page.evaluate((): void => {
            document.body.classList.remove('highcharts-dark');
            document.querySelector(
                '.specific-palette-chart'
            )?.parentElement.classList.remove('highcharts-dark');

            // Set specific chart palette to dark mode
            const specificChart = Highcharts.charts.find(
                chart => chart?.container.classList.contains(
                    'specific-palette-chart'
                )
            );
            specificChart?.update({
                palette: {
                    colorScheme: 'dark'
                }
            });
        });

        // The global chart should now be in light mode
        expect(await getBackgroundColor('global-palette-chart'))
            .toBe('rgb(255, 255, 255)');

        // The specific chart should also be in dark mode
        expect(await getBackgroundColor('specific-palette-chart'))
            .toBe('rgb(20, 20, 20)');
    });
});
