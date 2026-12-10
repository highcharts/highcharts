import { Chart, Title } from '@highcharts/react';
import { TreegraphSeries } from '@highcharts/react/series/Treegraph';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { data } from './data';

export default function TreegraphInvertedChart() {
    return (
        <Chart
            inverted
            options={{
                chart: {
                    marginBottom: 170
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title align="left">Inverted treegraph</Title>
            <Exporting />
            <Accessibility />
            <TreegraphSeries
                data={data}
                options={{
                    tooltip: {
                        pointFormat: '{point.name}'
                    },
                    dataLabels: {
                        pointFormat: '{point.name}',
                        style: {
                            whiteSpace: 'nowrap',
                            color: 'var(--highcharts-neutral-color-100, #000)',
                            textOutline: '3px contrast'
                        },
                        crop: false
                    },
                    marker: {
                        radius: 6
                    },
                    levels: [
                        {
                            level: 1,
                            dataLabels: {
                                align: 'left',
                                x: 20
                            }
                        },
                        {
                            level: 2,
                            colorByPoint: true,
                            dataLabels: {
                                verticalAlign: 'bottom',
                                y: -20
                            }
                        },
                        {
                            level: 3,
                            colorVariation: {
                                key: 'brightness',
                                to: -0.5
                            },
                            dataLabels: {
                                verticalAlign: 'top',
                                rotation: 90,
                                y: 20
                            }
                        }
                    ]
                }}
            />
        </Chart>
    );
}
