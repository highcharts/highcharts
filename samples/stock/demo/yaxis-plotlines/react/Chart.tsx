import { StockChart } from '@highcharts/react/Stock';
import { Title, YAxis } from '@highcharts/react';
import { LineSeries } from '@highcharts/react/series/Line';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { useChartData } from './hooks/useChartData';

export default function YaxisPlotlinesChart() {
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
                plotLines={[
                    {
                        value: minRate ?? undefined,
                        color: 'green',
                        dashStyle: 'ShortDash',
                        width: 2,
                        label: {
                            text: 'Last quarter minimum',
                            y: 15
                        }
                    },
                    {
                        value: maxRate ?? undefined,
                        color: 'red',
                        dashStyle: 'ShortDash',
                        width: 2,
                        label: {
                            text: 'Last quarter maximum'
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
