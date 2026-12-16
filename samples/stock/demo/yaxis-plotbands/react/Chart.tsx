import { StockChart } from '@highcharts/react/Stock';
import { Title, YAxis } from '@highcharts/react';
import { LineSeries } from '@highcharts/react/series/Line';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { useChartData } from './hooks/useChartData';

export default function YaxisPlotbandsChart() {
    const chartData = useChartData();

    if (!chartData) {
        return null;
    }

    const { data, minRate, maxRate } = chartData;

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
            <YAxis
                plotBands={[
                    {
                        from: minRate ?? undefined,
                        to: maxRate ?? undefined,
                        color: 'rgba(68, 170, 213, 0.2)',
                        label: {
                            text: "Last quarter year's value range"
                        }
                    }
                ]}
            >
                Stock price
            </YAxis>
            <Exporting />
            <Accessibility />
            <LineSeries
                name="AAPL Stock Price"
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
