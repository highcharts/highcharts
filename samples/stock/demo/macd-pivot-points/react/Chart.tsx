import { useEffect, useState } from 'react';
import { StockChart } from '@highcharts/react/Stock';
import { YAxis, Title, Subtitle } from '@highcharts/react';
import 'highcharts/es-modules/masters/modules/stock.src.js';
import {
    OHLCSeries,
    type OHLCSeriesProps
} from '@highcharts/react/series/OHLC';
import { PivotPointsSeries } from '@highcharts/react/indicators/PivotPoints';
import { MACDSeries } from '@highcharts/react/indicators/MACD';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/modules/drag-panes.src.js';

export default function MacdPivotPointsChart() {
    const [data, setData] = useState<NonNullable<
        OHLCSeriesProps['data']
    > | null>(null);

    useEffect(() => {
        let cancelled = false;
        // Load the dataset
        fetch('https://demo-live-data.highcharts.com/aapl-ohlc.json')
            .then((response) => response.json())
            .then((json: NonNullable<OHLCSeriesProps['data']>) => {
                if (!cancelled) setData(json);
            })
            .catch((error) => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    if (!data) return null;

    return (
        <StockChart
            options={{
                rangeSelector: {
                    selected: 2
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <YAxis
                height="75%"
                resize={{
                    enabled: true
                }}
                labels={{
                    align: 'right',
                    x: -3
                }}
            >
                AAPL
            </YAxis>
            <YAxis
                top="75%"
                height="25%"
                labels={{
                    align: 'right',
                    x: -3
                }}
                offset={0}
            >
                MACD
            </YAxis>
            <Title>AAPL Stock Price</Title>
            <Subtitle>With MACD and Pivot Points technical indicators</Subtitle>
            <Exporting />
            <Accessibility />
            <OHLCSeries
                id="aapl"
                name="AAPL Stock Price"
                data={data}
                options={{
                    zIndex: 1
                }}
            />
            <PivotPointsSeries
                options={{
                    linkedTo: 'aapl',
                    zIndex: 0,
                    lineWidth: 1,
                    dataLabels: {
                        overflow: 'allow',
                        crop: false,
                        y: 4,
                        style: {
                            fontSize: 9
                        }
                    }
                }}
            />
            <MACDSeries
                options={{
                    yAxis: 1,
                    linkedTo: 'aapl'
                }}
            />
        </StockChart>
    );
}
