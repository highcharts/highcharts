import { StockChart } from '@highcharts/react/Stock';
import { Title, YAxis } from '@highcharts/react';
import { CandlestickSeries } from '@highcharts/react/series/Candlestick';
import { HeikinAshiSeries } from '@highcharts/react/series/HeikinAshi';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { useChartData } from './hooks/useChartData';

export default function HeikinashiChart() {
    const data = useChartData();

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
