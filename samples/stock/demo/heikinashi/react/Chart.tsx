import { useEffect, useState } from 'react';
import { StockChart } from '@highcharts/react/Stock';
import { Title, YAxis } from '@highcharts/react';
import 'highcharts/es-modules/masters/modules/stock.src.js';
import {
    CandlestickSeries,
    type CandlestickSeriesProps
} from '@highcharts/react/series/Candlestick';
import { HeikinAshiSeries } from '@highcharts/react/series/HeikinAshi';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function HeikinashiChart() {
    const [data, setData] = useState<NonNullable<
        CandlestickSeriesProps['data']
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
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title align="left">
                Candlestick and Heikin Ashi series comparison
            </Title>
            <YAxis height="50%">Candlestick</YAxis>
            <YAxis top="50%" height="50%" offset={0}>
                Heikin Ashi
            </YAxis>
            <Exporting />
            <Accessibility />
            <CandlestickSeries name="Candlestick" data={data} />
            <HeikinAshiSeries
                name="Heikin Ashi"
                data={data}
                options={{
                    yAxis: 1,
                    tooltip: {
                        valueDecimals: 2
                    }
                }}
            />
        </StockChart>
    );
}
