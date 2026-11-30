import { Chart, Title, Subtitle, Tooltip } from '@highcharts/react';
import { TreemapSeries } from '@highcharts/react/series/Treemap';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function TreemapWithLevelsChart() {
    return (
        <Chart>
            <Title align="left">Norwegian regions and counties by area</Title>
            <Subtitle align="left">
                Source:{' '}
                <a href="https://snl.no/Norge" target="_blank">
                    SNL
                </a>
            </Subtitle>
            <Tooltip
                pointFormat={
                    'The area of <b>{point.name}</b> is \
            <b>{point.value} km²</b>'
                }
            />
            <Exporting />
            <Accessibility />
            <TreemapSeries
                name="Norge"
                data={[
                    {
                        id: 'A',
                        name: 'Nord-Norge',
                        color: '#50FFB1'
                    },
                    {
                        id: 'B',
                        name: 'Trøndelag',
                        color: '#F5FBEF'
                    },
                    {
                        id: 'C',
                        name: 'Vestlandet',
                        color: '#A09FA8'
                    },
                    {
                        id: 'D',
                        name: 'Østlandet',
                        color: '#E7ECEF'
                    },
                    {
                        id: 'E',
                        name: 'Sørlandet',
                        color: '#A9B4C2'
                    },
                    {
                        name: 'Troms og Finnmark',
                        parent: 'A',
                        value: 70923
                    },
                    {
                        name: 'Nordland',
                        parent: 'A',
                        value: 35759
                    },
                    {
                        name: 'Trøndelag',
                        parent: 'B',
                        value: 39494
                    },
                    {
                        name: 'Møre og Romsdal',
                        parent: 'C',
                        value: 13840
                    },
                    {
                        name: 'Vestland',
                        parent: 'C',
                        value: 31969
                    },
                    {
                        name: 'Rogaland',
                        parent: 'C',
                        value: 8576
                    },
                    {
                        name: 'Viken',
                        parent: 'D',
                        value: 22768
                    },
                    {
                        name: 'Innlandet',
                        parent: 'D',
                        value: 49391
                    },
                    {
                        name: 'Oslo',
                        parent: 'D',
                        value: 454
                    },
                    {
                        name: 'Vestfold og Telemark',
                        parent: 'D',
                        value: 15925
                    },
                    {
                        name: 'Agder',
                        parent: 'E',
                        value: 14981
                    }
                ]}
                options={{
                    allowTraversingTree: true,
                    alternateStartingDirection: true,
                    dataLabels: {
                        format: '{point.name}',
                        style: {
                            textOutline: 'none'
                        }
                    },
                    borderRadius: 3,
                    nodeSizeBy: 'leaf',
                    levels: [
                        {
                            level: 1,
                            layoutAlgorithm: 'sliceAndDice',
                            groupPadding: 3,
                            dataLabels: {
                                headers: true,
                                enabled: true,
                                style: {
                                    fontSize: '0.6em',
                                    fontWeight: 'normal',
                                    textTransform: 'uppercase',
                                    color: 'var(--highcharts-neutral-color-100, #000)'
                                }
                            },
                            borderWidth: 1,
                            colorByPoint: true
                        },
                        {
                            level: 2,
                            dataLabels: {
                                enabled: true,
                                inside: false
                            }
                        }
                    ]
                }}
            />
        </Chart>
    );
}
