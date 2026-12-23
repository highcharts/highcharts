import { StockChart } from '@highcharts/react/Stock';
import { Title, Subtitle } from '@highcharts/react';
import { LineSeries } from '@highcharts/react/series/Line';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { useChartData } from './hooks/useChartData';

export default function StyledScrollbarChart() {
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
                scrollbar: {
                    barBorderRadius: 0,
                    barBorderWidth: 1,
                    buttonsEnabled: true,
                    height: 14,
                    margin: 0,
                    rifleColor: 'var(--highcharts-neutral-color-80, #333)',
                    trackBackgroundColor:
                        'var(--highcharts-neutral-color-5, #f2f2f2)',
                    trackBorderRadius: 0
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>AAPL Stock Price</Title>
            <Subtitle>Stock chart with scrollbar styling</Subtitle>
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
