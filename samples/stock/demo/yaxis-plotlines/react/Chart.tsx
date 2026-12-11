import { useEffect, useMemo, useState } from 'react';
import { StockChart } from '@highcharts/react/Stock';
import { Title, YAxis } from '@highcharts/react';
import { LineSeries } from '@highcharts/react/series/Line';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { getQuarterRange } from './utils';

export default function YaxisPlotlinesChart() {
    const [data, setData] = useState<number[][] | null>(null);

    useEffect(() => {
        let cancelled = false;

        // Load the dataset
        fetch('https://demo-live-data.highcharts.com/aapl-c.json')
            .then((response) => response.json())
            .then((json: number[][]) => {
                if (!cancelled) {
                    setData(json);
                }
            })
            .catch((error) => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    const range = useMemo(() => (data ? getQuarterRange(data) : null), [data]);

    if (!data || !range) {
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
            <Title>AAPL Stock Price</Title>
            <YAxis
                plotLines={[
                    {
                        value: range.minRate ?? undefined,
                        color: 'green',
                        dashStyle: 'ShortDash',
                        width: 2,
                        label: {
                            text: 'Last quarter minimum',
                            y: 15
                        }
                    },
                    {
                        value: range.maxRate ?? undefined,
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
