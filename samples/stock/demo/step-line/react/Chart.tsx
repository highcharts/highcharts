import { useEffect, useState } from 'react';
import { StockChart, Highcharts } from '@highcharts/react/Stock';
import { Title, YAxis, Legend, Tooltip, PlotOptions } from '@highcharts/react';
import { LineSeries } from '@highcharts/react/series/Line';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import type { SeriesData } from './types';

Highcharts.Templating.helpers.lastValue = function (
    ...args: { ctx: { data: { y: number }[] } }[]
) {
    const data = args[0].ctx.data;
    return data[data.length - 1].y.toFixed(2);
};

export default function StepLineChart() {
    const [data, setData] = useState<SeriesData | null>(null);

    // Load the dataset
    useEffect(() => {
        let cancelled = false;

        fetch(
            'https://cdn.jsdelivr.net/gh/highcharts/highcharts@a9dcb12aad/samples/data/investment-simulator.json'
        )
            .then((response) => response.json())
            .then((result) => {
                if (!cancelled) {
                    setData(result);
                }
            })
            .catch((error) => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    if (!data) {
        return null;
    }

    return (
        <StockChart
            options={{
                rangeSelector: {
                    selected: 4
                },
                responsive: {
                    rules: [
                        {
                            condition: {
                                minWidth: 1200
                            },
                            chartOptions: {
                                legend: {
                                    align: 'right',
                                    layout: 'proximate',
                                    labelFormat:
                                        '{name} <b>({lastValue} EUR)</b>'
                                }
                            }
                        }
                    ]
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>Investment simulator</Title>
            <YAxis opposite={false} labels={{ align: 'left', x: 0 }} />
            <Legend enabled />
            <Tooltip valueSuffix=" EUR" />
            <PlotOptions
                series={{
                    tooltip: {
                        valueDecimals: 2
                    },
                    pointStart: '2023-01-01',
                    pointIntervalUnit: 'day'
                }}
            />
            <Exporting />
            <Accessibility />
            <LineSeries
                name="Invested amount"
                data={data[0]}
                options={{ step: 'left' }}
            />
            <LineSeries name="Portfolio value" data={data[1]} />
        </StockChart>
    );
}
