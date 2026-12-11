import { Chart, Title } from '@highcharts/react';
import { TreegraphSeries } from '@highcharts/react/series/Treegraph';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { data } from './data';

export default function TreegraphChart() {
    return (
        <Chart
            height={1200}
            options={{ chart: { spacingBottom: 30, marginRight: 120 } }}
            containerProps={{ id: 'container' }}
        >
            <Title>Phylogenetic language tree</Title>
            <Exporting />
            <Accessibility />
            <TreegraphSeries
                data={data}
                options={{
                    keys: ['parent', 'id', 'level'],
                    clip: false,
                    marker: {
                        symbol: 'circle',
                        radius: 6,
                        fillColor: '#ffffff',
                        lineWidth: 3
                    },
                    dataLabels: {
                        align: 'left',
                        pointFormat: '{point.id}',
                        style: {
                            color: 'var(--highcharts-neutral-color-100, #000)',
                            textOutline: '3px contrast',
                            whiteSpace: 'nowrap'
                        },
                        x: 24,
                        crop: false,
                        overflow: 'allow'
                    },
                    levels: [
                        {
                            level: 1,
                            levelIsConstant: false
                        },
                        {
                            level: 2,
                            colorByPoint: true
                        },
                        {
                            level: 3,
                            colorVariation: {
                                key: 'brightness',
                                to: -0.5
                            }
                        },
                        {
                            level: 4,
                            colorVariation: {
                                key: 'brightness',
                                to: 0.5
                            }
                        },
                        {
                            level: 6,
                            dataLabels: {
                                x: 10
                            },
                            marker: {
                                radius: 4
                            }
                        }
                    ]
                }}
            />
        </Chart>
    );
}
