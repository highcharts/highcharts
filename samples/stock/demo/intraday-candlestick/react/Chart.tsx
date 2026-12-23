import { StockChart } from '@highcharts/react/Stock';
import { Title } from '@highcharts/react';
import { CandlestickSeries } from '@highcharts/react/series/Candlestick';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { useChartData } from './hooks/useChartData';

export default function IntradayCandlestickChart() {
    const data = useChartData();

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
