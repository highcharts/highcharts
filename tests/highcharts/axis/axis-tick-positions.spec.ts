import { test, expect, createChart } from '~/fixtures.ts';

test.describe('Axis tick positions, #23120', () => {
    test(
        'Should render unsorted tickPositions on a linked non-categorical ' +
        'y-axis',
        async ({ page }) => {
            const tickPositions = [0, 50, 100, 25, 75];
            const chart = await createChart(page, {
                chart: {
                    animation: false
                },
                yAxis: [{
                    min: 0,
                    max: 100
                }, {
                    linkedTo: 0,
                    tickPositions
                }],
                series: [{
                    data: [10, 50, 90]
                }]
            });

            const getState = () => chart.evaluate(c => {
                const axis = c.yAxis[1];

                return {
                    tickPositions: [...axis.tickPositions],
                    activeTicks: axis.tickPositions.filter(
                        pos => axis.ticks[pos]?.isActive
                    ),
                    labels: Array.from(
                        axis.labelGroup?.element.querySelectorAll('text') || [],
                        (el: Element) => el.textContent
                    ),
                    optionTickPositions: [
                        ...(axis.options.tickPositions || [])
                    ]
                };
            });

            const state = await getState();

            expect(
                state.tickPositions,
                'Linked axis tick positions should be sorted'
            ).toEqual([0, 25, 50, 75, 100]);
            expect(
                state.activeTicks,
                'All tick labels should render on the linked axis'
            ).toEqual([0, 25, 50, 75, 100]);
            expect(
                state.labels,
                'All tick labels should be rendered'
            ).toEqual(['0', '25', '50', '75', '100']);
            expect(
                state.optionTickPositions,
                'The input tickPositions should not be modified'
            ).toEqual(tickPositions);

            await chart.evaluate(c => {
                c.yAxis[1].update({
                    tickPositions: [100, 0, 25, 75, 50]
                });
            });

            const updatedState = await getState();

            expect(
                updatedState.activeTicks,
                'All tick labels should render when the largest value is first'
            ).toEqual([0, 25, 50, 75, 100]);
            expect(
                updatedState.labels,
                'All tick labels should be rendered when the largest value is ' +
                'first'
            ).toEqual(['0', '25', '50', '75', '100']);
        }
    );
});
