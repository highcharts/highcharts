import { Chart, Highcharts, Title, Subtitle, Tooltip } from '@highcharts/react';
import { SunburstSeries } from '@highcharts/react/series/Sunburst';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { data } from './data';

export default function SunburstChart() {
    return (
        <Chart
            height="100%"
            // Let the center circle be white transparent
            colors={['#ffffff01'].concat(
                Highcharts.getOptions().colors as string[]
            )}
            options={{
                responsive: {
                    rules: [
                        {
                            condition: {
                                maxWidth: 500
                            },
                            chartOptions: {
                                chart: {
                                    height: '125%'
                                }
                            }
                        }
                    ]
                }
            }}
        >
            <Title>World population 2023</Title>
            <Subtitle>
                Source{' '}
                <a href="https://en.wikipedia.org/wiki/List_of_countries_by_population_(United_Nations)">
                    Wikipedia
                </a>
            </Subtitle>
            <Tooltip
                headerFormat=""
                pointFormat={
                    'The population of <b>{point.name}</b> is <b>' +
                    '{point.value}</b>'
                }
            />
            <Exporting />
            <Accessibility />
            <SunburstSeries
                data={data}
                name="Root"
                options={{
                    allowTraversingTree: true,
                    borderRadius: 3,
                    cursor: 'pointer',
                    dataLabels: {
                        format: '{point.name}',
                        filter: {
                            property: 'innerArcLength',
                            operator: '>',
                            value: 16
                        }
                    },
                    levels: [
                        {
                            level: 1,
                            levelIsConstant: false,
                            dataLabels: {
                                filter: {
                                    property: 'outerArcLength',
                                    operator: '>',
                                    value: 64
                                }
                            }
                        },
                        {
                            level: 2,
                            colorByPoint: true
                        },
                        {
                            level: 3,
                            colorVariation: {
                                key: 'brightness',
                                to: -1
                            }
                        },
                        {
                            level: 4,
                            colorVariation: {
                                key: 'brightness',
                                to: 1
                            }
                        }
                    ]
                }}
            />
        </Chart>
    );
}
