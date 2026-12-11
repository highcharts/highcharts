import { useEffect, useState } from 'react';
import { StockChart } from '@highcharts/react/Stock';
import { Title, Subtitle } from '@highcharts/react';
import {
    LineSeries,
    type LineSeriesProps
} from '@highcharts/react/series/Line';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function StyledScrollbarChart() {
    const [data, setData] = useState<NonNullable<
        LineSeriesProps['data']
    > | null>(null);

    useEffect(() => {
        let cancelled = false;

        // Load the dataset
        fetch('https://demo-live-data.highcharts.com/aapl-c.json')
            .then((response) => response.json())
            .then((json: NonNullable<LineSeriesProps['data']>) => {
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
