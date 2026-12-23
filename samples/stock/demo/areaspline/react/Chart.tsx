import { StockChart } from '@highcharts/react/Stock';
import { Title, XAxis } from '@highcharts/react';
import { AreaSplineSeries } from '@highcharts/react/series/AreaSpline';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { useChartData } from './hooks/useChartData';

import 'highcharts/es-modules/masters/modules/price-indicator.src.js';

export default function AreasplineChart() {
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
            <Title>AAPL Stock Price</Title>
            <XAxis overscroll="40px" />
            <Exporting />
            <Accessibility />
            <AreaSplineSeries
                name="AAPL Stock Price"
                data={data}
                color="#2caffe"
                options={{
                    threshold: null,
                    tooltip: {
                        valueDecimals: 2
                    },
                    fillColor: {
                        linearGradient: {
                            x1: 0,
                            y1: 0,
                            x2: 0,
                            y2: 1
                        },
                        stops: [
                            [0, '#2caffe'],
                            [1, '#2caffe00']
                        ]
                    },
                    lastPrice: {
                        enabled: true,
                        color: 'transparent',
                        label: {
                            enabled: true,
                            backgroundColor: '#2caffe',
                            style: {
                                color: '#fff'
                            }
                        }
                    }
                }}
            />
        </StockChart>
    );
}
