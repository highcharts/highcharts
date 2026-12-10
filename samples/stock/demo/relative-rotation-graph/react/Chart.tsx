import {
    Chart,
    Legend,
    Title,
    PlotOptions,
    Tooltip,
    XAxis,
    YAxis
} from '@highcharts/react';
import { ScatterSeries } from '@highcharts/react/series/Scatter';
import { SeriesLabel } from '@highcharts/react/modules/SeriesLabel';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/modules/annotations.src.js';

export default function RelativeRotationGraphChart() {
    return (
        <Chart
            height="90%"
            backgroundColor="var(--highcharts-neutral-color-3, #f7f7f8)"
            spacing={[10, 85, 15, 20]}
            options={{
                chart: {
                    plotBorderRadius: 10,
                    plotBorderWidth: 10,
                    plotBorderColor: 'var(--highcharts-background-color, #fff)',
                    style: {
                        fontFamily: 'IBM Plex Sans'
                    },
                    className: 'rounded-plot-border'
                },
                annotations: [
                    {
                        draggable: '',
                        shapeOptions: {
                            type: 'path',
                            strokeWidth: 0
                        },
                        zIndex: 0,
                        shapes: [
                            {
                                fill: {
                                    radialGradient: {
                                        cx: 0,
                                        cy: 1,
                                        r: 1.1
                                    },
                                    stops: [
                                        [0, 'rgba(255, 0, 0, 0.3)'],
                                        [1, 'rgba(255,255,255, 0.1)']
                                    ]
                                },
                                points: [
                                    {
                                        x: 96,
                                        y: 100,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 100,
                                        y: 100,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 100,
                                        y: 96,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 96,
                                        y: 96,
                                        xAxis: 0,
                                        yAxis: 0
                                    }
                                ]
                            },
                            {
                                fill: {
                                    radialGradient: {
                                        cx: 0,
                                        cy: 0,
                                        r: 1.1
                                    },
                                    stops: [
                                        [0, 'rgba(0, 0, 255, 0.2)'],
                                        [1, 'rgba(255,255,255, 0.1)']
                                    ]
                                },
                                points: [
                                    {
                                        x: 96,
                                        y: 104,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 100,
                                        y: 104,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 100,
                                        y: 100,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 96,
                                        y: 100,
                                        xAxis: 0,
                                        yAxis: 0
                                    }
                                ]
                            },
                            {
                                fill: {
                                    radialGradient: {
                                        cx: 1,
                                        cy: 0,
                                        r: 1.1
                                    },
                                    stops: [
                                        [0, 'rgba(0, 255, 0, 0.2)'],
                                        [1, 'rgba(255,255,255, 0.1)']
                                    ]
                                },
                                points: [
                                    {
                                        x: 100,
                                        y: 104,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 104,
                                        y: 104,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 104,
                                        y: 100,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 100,
                                        y: 100,
                                        xAxis: 0,
                                        yAxis: 0
                                    }
                                ]
                            },
                            {
                                fill: {
                                    radialGradient: {
                                        cx: 1,
                                        cy: 1,
                                        r: 1.1
                                    },
                                    stops: [
                                        [0, 'rgba(255, 255, 0, 0.3)'],
                                        [1, 'rgba(255,255,255, 0.1)']
                                    ]
                                },
                                points: [
                                    {
                                        x: 100,
                                        y: 100,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 104,
                                        y: 100,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 104,
                                        y: 96,
                                        xAxis: 0,
                                        yAxis: 0
                                    },
                                    {
                                        x: 100,
                                        y: 96,
                                        xAxis: 0,
                                        yAxis: 0
                                    }
                                ]
                            }
                        ],
                        labelOptions: {
                            backgroundColor: 'transparent',
                            borderWidth: 0,
                            y: 0,
                            padding: 10,
                            style: {
                                fontSize: '12px',
                                fontWeight: '700',
                                textOutline:
                                    '3px light-dark(#ffffff80, #00000080)'
                            }
                        },
                        labels: [
                            {
                                text: 'LAGGING',
                                style: {
                                    color: '#c80056'
                                },
                                point: {
                                    x: 96,
                                    y: 96,
                                    xAxis: 0,
                                    yAxis: 0
                                }
                            },
                            {
                                text: 'IMPROVING',
                                style: {
                                    color: '#2e6fcb'
                                },
                                point: {
                                    x: 96,
                                    y: 104,
                                    xAxis: 0,
                                    yAxis: 0
                                }
                            },
                            {
                                text: 'LEADING',
                                style: {
                                    color: '#008224'
                                },
                                point: {
                                    x: 104,
                                    y: 104,
                                    xAxis: 0,
                                    yAxis: 0
                                }
                            },
                            {
                                text: 'WEAKENING',
                                style: {
                                    color: '#9a5c00'
                                },
                                point: {
                                    x: 104,
                                    y: 96,
                                    xAxis: 0,
                                    yAxis: 0
                                }
                            }
                        ]
                    }
                ],
                navigation: {
                    buttonOptions: {
                        theme: {
                            fill: 'none'
                        },
                        y: -7
                    }
                },
                responsive: {
                    rules: [
                        {
                            condition: {
                                maxWidth: 500
                            },
                            chartOptions: {
                                chart: {
                                    spacing: [10, 10, 15, 10],
                                    height: '100%',
                                    plotBorderWidth: 7
                                },
                                title: {
                                    style: {
                                        fontSize: 13
                                    }
                                },
                                plotOptions: {
                                    series: {
                                        label: {
                                            enabled: false
                                        }
                                    }
                                },
                                xAxis: {
                                    labels: {
                                        distance: 6,
                                        style: {
                                            fontSize: '0.6em'
                                        }
                                    },
                                    title: {
                                        style: {
                                            fontWeight: 'normal'
                                        }
                                    }
                                },
                                yAxis: {
                                    labels: {
                                        distance: 8,
                                        style: {
                                            fontSize: '0.6em'
                                        }
                                    },
                                    title: {
                                        style: {
                                            fontWeight: 'normal'
                                        }
                                    }
                                }
                            }
                        }
                    ]
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Legend enabled={false} />
            <Title>Relative Rotation Graph®</Title>
            <PlotOptions
                series={{
                    lineWidth: 2,
                    marker: {
                        enabled: true,
                        radius: 3,
                        symbol: 'circle'
                    }
                }}
            />
            <Tooltip
                pointFormat={
                    'RS-Ratio®: <b>{point.x}</b></br>' +
                    'RS-Momentum®: <b>{point.y}</b>'
                }
            />
            <XAxis
                min={96}
                max={104}
                plotLines={[
                    {
                        value: 100,
                        width: 1,
                        color: 'var(--highcharts-neutral-color-80)',
                        zIndex: 1
                    }
                ]}
                title={{
                    style: {
                        fontWeight: 'bold'
                    }
                }}
                tickWidth={0}
                lineWidth={0}
                gridLineWidth={1}
            >
                JdK RS-Ratio®
            </XAxis>
            <YAxis
                min={96}
                max={104}
                plotLines={[
                    {
                        value: 100,
                        width: 1,
                        color: 'var(--highcharts-neutral-color-80)',
                        zIndex: 1
                    }
                ]}
                title={{
                    style: {
                        fontWeight: 'bold'
                    }
                }}
                gridLineWidth={1}
            >
                JdK RS-Momentum®
            </YAxis>
            <SeriesLabel />
            <Exporting />
            <Accessibility />
            <ScatterSeries
                name="Stock 1"
                color="light-dark(#9a5c00, #eaff00)"
                data={[
                    [102, 102],
                    [102.25, 101.5],
                    [102.5, 101],
                    [102.875, 99.5],
                    [102.625, 98.25],
                    [102.375, 97.875],
                    [101.75, 98],
                    [101.375, 98]
                ]}
            />
            <ScatterSeries
                name="Stock 2"
                color="light-dark(#004bb3, #2caffe)"
                data={[
                    [101.8, 98.3],
                    [101.4, 97.5],
                    [100.6, 97.25],
                    [99.9, 97.625],
                    [99.9, 98.5],
                    [99.8, 99.75],
                    [99.8, 100],
                    [99.9, 102],
                    [100, 102.5]
                ]}
            />
            <ScatterSeries
                name="Stock 3"
                color="light-dark(#008224, #00e676)"
                data={[
                    [98, 96.5],
                    [97.2, 97],
                    [97.1, 98],
                    [97, 99],
                    [97, 99.5],
                    [97.05, 100],
                    [97.1, 100.5],
                    [97.15, 100.8],
                    [97.2, 101.3],
                    [97.3, 102],
                    [97.4, 102.5],
                    [97.8, 103],
                    [98.1, 103.2],
                    [98.6, 103.4],
                    [99.1, 103.5],
                    [99.6, 103.6],
                    [100.4, 103.5]
                ]}
            />
            <ScatterSeries
                name="Stock 4"
                color="#008224"
                data={[
                    [98.5, 98.5],
                    [98.7, 99],
                    [99, 99.3],
                    [99.3, 100],
                    [99.5, 100.5],
                    [100, 101.3],
                    [100.5, 101.8],
                    [101.3, 103]
                ]}
            />
        </Chart>
    );
}
