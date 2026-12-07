import { useEffect, useState } from 'react';
import { StockChart } from '@highcharts/react/Stock';
import { Title, XAxis } from '@highcharts/react';
import { LineSeries } from '@highcharts/react/series/Line';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/modules/price-indicator.src.js';

import type { LineData } from './types';

export default function BasicLineChart() {
    const [data, setData] = useState<LineData | null>(null);

    useEffect(() => {
        let cancelled = false;

        fetch('https://demo-live-data.highcharts.com/aapl-c.json')
            .then((response) => response.json())
            .then((json: LineData) => {
                if (!cancelled) {
                    setData(json);
                }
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
                    selected: 1
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>AAPL Stock Price</Title>
            <XAxis overscroll="10px" />
            <Exporting />
            <Accessibility />
            <LineSeries
                name="AAPL"
                data={data}
                options={{
                    tooltip: {
                        valueDecimals: 2
                    },
                    lastPrice: {
                        enabled: true,
                        color: 'transparent',
                        label: {
                            enabled: true,
                            backgroundColor:
                                'var(--highcharts-background-color)',
                            borderColor: '#2caffe',
                            borderWidth: 1,
                            style: {
                                color: 'var(--highcharts-neutral-color)'
                            }
                        }
                    }
                }}
            />
        </StockChart>
    );
}
