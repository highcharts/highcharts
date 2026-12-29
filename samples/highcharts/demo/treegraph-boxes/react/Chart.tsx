import { Chart, Title } from '@highcharts/react';
import { TreegraphSeries } from '@highcharts/react/series/Treegraph';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { treegraphData } from './data';

export default function TreegraphBoxesChart() {
    return (
        <Chart containerProps={{ id: 'container' }}>
            <Title>Treegraph with box layout</Title>
            <Exporting />
            <Accessibility />
            <TreegraphSeries
                data={treegraphData}
                options={{
                    tooltip: {
                        pointFormat: '{point.name}'
                    },
                    marker: {
                        symbol: 'rect'
                    },
                    nodeWidth: '25%',
                    borderRadius: 10,
                    dataLabels: {
                        pointFormat: '{point.name}',
                        style: {
                            whiteSpace: 'nowrap'
                        }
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
                        }
                    ]
                }}
            />
        </Chart>
    );
}
