import { useEffect, useState } from 'react';
import {
    Chart,
    Title,
    PlotOptions,
    Tooltip,
    XAxis,
    YAxis
} from '@highcharts/react';
import { SplineSeries } from '@highcharts/react/series/Spline';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/modules/parallel-coordinates.src.js';

export default function ParallelCoordinatesChart() {
    const [data, setData] = useState<number[][] | null>(null);

    useEffect(() => {
        let cancelled = false;
        fetch('https://www.highcharts.com/samples/data/marathon.json')
            .then((response) => response.json())
            .then((json: number[][]) => {
                if (!cancelled) setData(json);
            })
            .catch((error) => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    if (!data) return null;

    return (
        <Chart
            colors={['rgba(11, 200, 200, 0.1)']}
            options={{
                chart: {
                    parallelCoordinates: true,
                    parallelAxes: {
                        lineWidth: 2
                    }
                },
                lang: {
                    accessibility: {
                        axis: {
                            yAxisDescriptionPlural:
                                'The chart has 7 Y axes across ' +
                                'the chart displaying Training date, Miles for ' +
                                'training run, Training time, Shoe brand, Running ' +
                                'pace per mile, Short or long, and After 2004.'
                        }
                    }
                }
            }}
        >
            <Title>Marathon runner analysis</Title>
            <PlotOptions
                series={{
                    accessibility: {
                        enabled: false
                    },
                    animation: false,
                    marker: {
                        enabled: false,
                        states: {
                            hover: {
                                enabled: false
                            }
                        }
                    },
                    shadow: false,
                    states: {
                        inactive: {
                            enabled: false
                        },
                        hover: {
                            halo: {
                                size: 0
                            }
                        }
                    },
                    events: {
                        mouseOver: function () {
                            this.group.toFront();
                        }
                    }
                }}
            />
            <Tooltip
                followPointer
                pointFormat={
                    '<span style="color:{point.color}">\u25CF</span>' +
                    'Runner {series.index}: <b>{point.formattedValue}</b><br/>'
                }
            />
            <XAxis
                categories={[
                    'Training date',
                    'Miles for training run',
                    'Training time',
                    'Shoe brand',
                    'Running pace per mile',
                    'Short or long',
                    'After 2004'
                ]}
                offset={10}
            />
            <YAxis type="datetime" tooltipValueFormat="{value:%Y-%m-%d}" />
            <YAxis min={0} tooltipValueFormat="{value} mile(s)" />
            <YAxis
                type="datetime"
                min={0}
                labels={{
                    format: '{value:%H:%M}'
                }}
            />
            <YAxis
                categories={[
                    'Other',
                    'Adidas',
                    'Mizuno',
                    'Asics',
                    'Brooks',
                    'New Balance',
                    'Izumi'
                ]}
            />
            <YAxis type="datetime" />
            <YAxis categories={['> 5miles', '< 5miles']} />
            <YAxis categories={['Before', 'After']} />
            <Exporting />
            <Accessibility />
            {data.map((set, i) => (
                <SplineSeries key={i} data={set} />
            ))}
        </Chart>
    );
}
