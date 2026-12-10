import {
    Chart,
    Title,
    Legend,
    Subtitle,
    PlotOptions,
    Tooltip,
    XAxis,
    YAxis
} from '@highcharts/react';
import { Data } from '@highcharts/react/modules/Data';
import { Exporting } from '@highcharts/react/modules/Exporting';

export default function LivedataColumnsChart() {
    return (
        <Chart type="bar" height={600} containerProps={{ id: 'container' }}>
            <Title>Server Monitoring Demo</Title>
            <Legend enabled={false} />
            <Subtitle>Instance Load</Subtitle>
            <PlotOptions
                bar={{
                    colorByPoint: true
                }}
                series={{
                    zones: [
                        {
                            color: '#4CAF50',
                            value: 0
                        },
                        {
                            color: '#8BC34A',
                            value: 10
                        },
                        {
                            color: '#CDDC39',
                            value: 20
                        },
                        {
                            color: '#CDDC39',
                            value: 30
                        },
                        {
                            color: '#FFEB3B',
                            value: 40
                        },
                        {
                            color: '#FFEB3B',
                            value: 50
                        },
                        {
                            color: '#FFC107',
                            value: 60
                        },
                        {
                            color: '#FF9800',
                            value: 70
                        },
                        {
                            color: '#FF5722',
                            value: 80
                        },
                        {
                            color: '#F44336',
                            value: 90
                        },
                        {
                            color: '#F44336',
                            value: Number.MAX_VALUE
                        }
                    ],
                    dataLabels: {
                        enabled: true,
                        format: '{point.y:.0f}%'
                    }
                }}
            />
            <Tooltip valueDecimals={1} valueSuffix="%" />
            <XAxis
                type="category"
                labels={{
                    style: {
                        fontSize: '10px'
                    }
                }}
            />
            <YAxis
                max={100}
                title={null}
                plotBands={[
                    {
                        from: 0,
                        to: 30,
                        color: '#00ff1533'
                    },
                    {
                        from: 30,
                        to: 70,
                        color: '#ffea0033'
                    },
                    {
                        from: 70,
                        to: 100,
                        color: '#ff002633'
                    }
                ]}
            />
            <Data
                csvURL="https://demo-live-data.highcharts.com/vs-load.csv"
                enablePolling
                dataRefreshRate={1}
            />
            <Exporting />
        </Chart>
    );
}
