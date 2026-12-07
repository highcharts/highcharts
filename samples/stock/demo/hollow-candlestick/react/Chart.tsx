import { useEffect, useState } from 'react';
import { StockChart } from '@highcharts/react/Stock';
import { Title } from '@highcharts/react';
import 'highcharts/es-modules/masters/modules/stock.src.js';
import {
    HollowCandlestickSeries,
    type HollowCandlestickSeriesProps
} from '@highcharts/react/series/HollowCandlestick';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function HollowCandlestickChart() {
    const [data, setData] = useState<NonNullable<
        HollowCandlestickSeriesProps['data']
    > | null>(null);

    useEffect(() => {
        let cancelled = false;

        // Load the dataset
        fetch('https://demo-live-data.highcharts.com/aapl-ohlcv.json')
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
                    selected: 1
                },
                navigator: {
                    series: {
                        color: 'var(--highcharts-color-0)'
                    }
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>AAPL Stock Price</Title>
            <Exporting />
            <Accessibility />
            <HollowCandlestickSeries name="Hollow Candlestick" data={data} />
        </StockChart>
    );
}
