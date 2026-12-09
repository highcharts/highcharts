import { useEffect, useState } from 'react';
import { StockChart } from '@highcharts/react/Stock';
import { Title, Subtitle } from '@highcharts/react';
import {
    AreaSeries,
    type AreaSeriesProps
} from '@highcharts/react/series/Area';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function IntradayAreaChart() {
    const [data, setData] = useState<NonNullable<
        AreaSeriesProps['data']
    > | null>(null);

    useEffect(() => {
        let cancelled = false;
        // Load the dataset
        fetch('https://www.highcharts.com/samples/data/new-intraday.json')
            .then((response) => response.json())
            .then((json: NonNullable<AreaSeriesProps['data']>) => {
                if (!cancelled) setData(json);
            })
            .catch((error) => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    if (!data) return null;

    return (
        <StockChart
            options={{
                rangeSelector: {
                    buttons: [
                        {
                            type: 'hour',
                            count: 1,
                            text: '1h'
                        },
                        {
                            type: 'day',
                            count: 1,
                            text: '1D'
                        },
                        {
                            type: 'all',
                            count: 1,
                            text: 'All'
                        }
                    ],
                    selected: 1,
                    inputEnabled: false
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>AAPL stock price by minute</Title>
            <Subtitle>Using ordinal X axis</Subtitle>
            <Exporting />
            <Accessibility />
            <AreaSeries
                name="AAPL"
                data={data}
                options={{
                    gapSize: 5,
                    tooltip: {
                        valueDecimals: 2
                    },
                    fillColor: {
                        linearGradient: {
                            x1: 0,
                            y1: 0,
                            x2: 0,
                            y2: 1
                        },
                        stops: [
                            [0, 'var(--highcharts-color-0, #2caffe)'],
                            [
                                1,
                                `color-mix(
                            in srgb,
                            var(--highcharts-color-0, #2caffe) 25%,
                            transparent
                        )`
                            ]
                        ]
                    },
                    threshold: null
                }}
            />
        </StockChart>
    );
}
