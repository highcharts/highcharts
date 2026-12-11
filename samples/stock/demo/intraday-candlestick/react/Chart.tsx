import { useState, useEffect } from 'react';
import { StockChart } from '@highcharts/react/Stock';
import { Title } from '@highcharts/react';
import {
    CandlestickSeries,
    type CandlestickSeriesProps
} from '@highcharts/react/series/Candlestick';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function IntradayCandlestickChart() {
    const [data, setData] = useState<CandlestickSeriesProps['data']>();

    useEffect(() => {
        let cancelled = false;

        // Load the dataset
        fetch('https://www.highcharts.com/samples/data/new-intraday.json')
            .then((response) => response.json())
            .then((json) => {
                if (!cancelled) {
                    setData(json);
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
            <Exporting />
            <Accessibility />
            <CandlestickSeries
                name="AAPL"
                data={data}
                options={{
                    tooltip: {
                        valueDecimals: 2
                    }
                }}
            />
        </StockChart>
    );
}
