import { useEffect, useState } from 'react';
import { StockChart } from '@highcharts/react/Stock';
import {
    Title,
    Subtitle,
    YAxis,
    Tooltip,
    PlotOptions
} from '@highcharts/react';
import 'highcharts/es-modules/masters/modules/stock.src.js';
import {
    CandlestickSeries,
    type CandlestickSeriesProps
} from '@highcharts/react/series/Candlestick';
import {
    ColumnSeries,
    type ColumnSeriesProps
} from '@highcharts/react/series/Column';
import { VBPSeries } from '@highcharts/react/indicators/VBP';
import { SMASeries } from '@highcharts/react/indicators/SMA';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/modules/drag-panes.src.js';

export default function SmaVolumeByPriceChart() {
    const [chartData, setChartData] = useState<{
        ohlc: NonNullable<CandlestickSeriesProps['data']>;
        volume: NonNullable<ColumnSeriesProps['data']>;
    } | null>(null);

    useEffect(() => {
        let cancelled = false;
        // Load the dataset
        fetch('https://demo-live-data.highcharts.com/aapl-ohlcv.json')
            .then((response) => response.json())
            .then((data: number[][]) => {
                if (cancelled) return;

                // Split the data set into ohlc and volume
                const ohlc: [number, number, number, number, number][] = [],
                    volume: [number, number][] = [],
                    dataLength = data.length;

                for (let i = 0; i < dataLength; i += 1) {
                    ohlc.push([
                        data[i][0], // the date
                        data[i][1], // open
                        data[i][2], // high
                        data[i][3], // low
                        data[i][4] // close
                    ]);

                    volume.push([
                        data[i][0], // the date
                        data[i][5] // the volume
                    ]);
                }

                setChartData({ ohlc, volume });
            })
            .catch((error) => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    if (!chartData) return null;

    return (
        <StockChart
            options={{
                rangeSelector: {
                    selected: 2
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>AAPL Historical</Title>
            <Subtitle>
                With SMA and Volume by Price technical indicators
            </Subtitle>
            <YAxis
                startOnTick={false}
                endOnTick={false}
                labels={{
                    align: 'right',
                    x: -3
                }}
                height="60%"
                lineWidth={2}
                resize={{
                    enabled: true
                }}
            >
                OHLC
            </YAxis>
            <YAxis
                labels={{
                    align: 'right',
                    x: -3
                }}
                top="65%"
                height="35%"
                offset={0}
                lineWidth={2}
            >
                Volume
            </YAxis>
            <Tooltip split />
            <PlotOptions
                series={{
                    dataGrouping: {
                        units: [
                            [
                                'week', // unit name
                                [1] // allowed multiples
                            ],
                            ['month', [1, 2, 3, 4, 6]]
                        ]
                    }
                }}
            />
            <Exporting />
            <Accessibility />
            <CandlestickSeries
                name="AAPL"
                id="aapl"
                data={chartData.ohlc}
                options={{
                    zIndex: 2
                }}
            />
            <ColumnSeries
                name="Volume"
                id="volume"
                data={chartData.volume}
                options={{
                    yAxis: 1
                }}
            />
            <VBPSeries
                options={{
                    linkedTo: 'aapl',
                    params: {
                        volumeSeriesID: 'volume'
                    },
                    dataLabels: {
                        enabled: false
                    },
                    zoneLines: {
                        enabled: false
                    }
                }}
            />
            <SMASeries
                options={{
                    linkedTo: 'aapl',
                    zIndex: 1,
                    marker: {
                        enabled: false
                    }
                }}
            />
        </StockChart>
    );
}
