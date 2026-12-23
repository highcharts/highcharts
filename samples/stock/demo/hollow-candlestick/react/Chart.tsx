import { StockChart } from '@highcharts/react/Stock';
import { Title } from '@highcharts/react';
import { HollowCandlestickSeries } from '@highcharts/react/series/HollowCandlestick';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { useChartData } from './hooks/useChartData';

export default function HollowCandlestickChart() {
    const data = useChartData();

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
