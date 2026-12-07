import {
    Chart,
    Title,
    Subtitle,
    Tooltip,
    Legend,
    XAxis,
    YAxis,
    PlotOptions
} from '@highcharts/react';
import { AreaSeries } from '@highcharts/react/series/Area';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/highcharts-more.src.js';
import 'highcharts/es-modules/masters/modules/parallel-coordinates.src.js';

export default function ParallelCoordinatesPolarChart() {
    return (
        <Chart
            options={{
                chart: {
                    parallelCoordinates: true,
                    parallelAxes: {
                        labels: {
                            style: {
                                opacity: 0.7,
                                fontSize: '11px',
                                color: 'var(--highcharts-neutral-color-100, #000)'
                            }
                        },
                        gridLineWidth: 0,
                        showFirstLabel: false,
                        minPadding: 0.2,
                        tickPixelInterval: 42,
                        lineWidth: 0
                    },
                    polar: true
                },
                pane: {
                    size: '80%',
                    startAngle: 72
                },
                responsive: {
                    rules: [
                        {
                            condition: {
                                maxWidth: 400
                            },
                            chartOptions: {
                                legend: {
                                    enabled: true,
                                    align: 'center',
                                    verticalAlign: 'bottom',
                                    layout: 'horizontal'
                                },
                                pane: {
                                    size: '50%'
                                },
                                chart: {
                                    parallelAxes: {
                                        labels: {
                                            enabled: false
                                        }
                                    }
                                }
                            }
                        },
                        {
                            condition: {
                                maxWidth: 520
                            },
                            chartOptions: {
                                pane: {
                                    size: '65%'
                                }
                            }
                        },
                        {
                            condition: {
                                minWidth: 420
                            },
                            chartOptions: {
                                chart: {
                                    parallelAxes: {
                                        labels: {
                                            enabled: true
                                        }
                                    }
                                }
                            }
                        }
                    ]
                }
            }}
        >
            <Title>Elemental property trends</Title>
            <Subtitle>
                Exploring diverse behaviors across states and groups
            </Subtitle>
            <Tooltip
                pointFormat={
                    '<span style="color:{point.color}">\u25CF</span> ' +
                    '{series.name}: <b>{point.formattedValue}</b><br/>'
                }
            />
            <Legend
                enabled
                borderWidth={1}
                borderRadius={5}
                align="right"
                verticalAlign="middle"
                layout="vertical"
                symbolHeight={8}
                symbolWidth={17}
                symbolRadius={3}
                squareSymbol={false}
            />
            <XAxis
                categories={[
                    'Atomic Number',
                    'Atomic Radius',
                    'Boiling Point',
                    'Density',
                    'Phase at STP'
                ]}
                labels={{
                    distance: 20,
                    style: {
                        fontWeight: 'bold'
                    }
                }}
                gridLineWidth={0}
                // Display custom grid lines in the center of the category
                plotLines={Array.from({ length: 5 }, (_, value) => ({
                    value,
                    width: 1,
                    dashStyle: 'Dot',
                    color: '#75738c'
                }))}
                min={0}
                max={5}
            />
            {/* Atomic Number */}
            <YAxis min={0} />
            {/* Atomic Radius */}
            <YAxis
                labels={{
                    format: '{value} pm'
                }}
            />
            {/* Boiling Point */}
            <YAxis
                labels={{
                    format: '{value} K'
                }}
                min={0}
            />
            {/* Density */}
            <YAxis
                labels={{
                    format: '{value} g/cm³'
                }}
            />
            {/* Phase */}
            <YAxis
                categories={['gas', 'liquid', 'solid']}
                min={-0.5}
                max={2.5}
            />
            <PlotOptions
                area={{
                    fillOpacity: 0,
                    states: {
                        hover: {
                            lineWidthPlus: 0
                        }
                    },
                    legendSymbol: 'rectangle'
                }}
            />
            <Exporting />
            <Accessibility />
            <AreaSeries name="Mercury (Hg)" data={[80, 151, 629, 13.546, 1]} />
            <AreaSeries name="Iron (Fe)" data={[26, 126, 3134, 7.874, 2]} />
            <AreaSeries name="Silver (Ag)" data={[47, 144, 2435, 10.503, 2]} />
            <AreaSeries name="Xenon (Xe)" data={[54, 108, 165, 3.408, 0]} />
        </Chart>
    );
}
