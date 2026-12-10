import { useEffect, useState } from 'react';
import {
    Chart,
    Highcharts,
    Title,
    Subtitle,
    XAxis,
    YAxis,
    Tooltip,
    PlotOptions
} from '@highcharts/react';
import { LineSeries } from '@highcharts/react/series/Line';
import { AreaRangeSeries } from '@highcharts/react/series/AreaRange';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/modules/data.src.js';

export default function ArearangeLineChart() {
    const [dataTable, setDataTable] = useState<Highcharts.DataTable | null>(
        null
    );

    useEffect(() => {
        let cancelled = false;

        fetch(
            'https://cdn.jsdelivr.net/gh/highcharts/highcharts@180fb2be6b/samples/data/who-height-for-age.csv'
        )
            .then((response) => response.text())
            .then((csv) => {
                if (!cancelled) {
                    setDataTable(new Highcharts.Data({ csv }).getDataTable());
                }
            })
            .catch((error) => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    if (!dataTable) {
        return null;
    }

    return (
        <Chart
            dataTable={dataTable}
            options={{
                chart: {
                    zooming: {
                        type: 'x'
                    }
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title align="left">
                Expected Healthy Growth for Boys and Girls
            </Title>
            <Subtitle align="left">
                Ranges showing ± 2 standard deviations. Source:{' '}
                <a
                    href="https://www.who.int/tools/child-growth-standards/standards/length-height-for-age"
                    target="_blank"
                >
                    WHO
                </a>
                .
            </Subtitle>
            <XAxis
                labels={{
                    // Subtract 0 to turn '01' into 1
                    format: '{subtract (value:%y) 0} years'
                }}
                minPadding={0}
                type="datetime"
                crosshair
            />
            <YAxis
                lineWidth={1}
                labels={{
                    format: '{value} cm'
                }}
            >
                Expected Height
            </YAxis>
            <Tooltip
                headerFormat={`<table>
                <caption>Age {subtract (point.x:%y) 0}
                    years{#if (lt (point.x:%y) 6)},
                    {subtract (point.x:%m) 1} months
                {/if}</caption>`}
                footerFormat="</table>"
                shared
                valueSuffix=" cm"
            />
            <PlotOptions
                series={{
                    dataMapping: {
                        x: 'ageMonths'
                    },
                    pointIntervalUnit: 'month',
                    pointStart: '2000-01-01',
                    relativeXValue: true
                }}
                line={{
                    lineWidth: 3,
                    tooltip: {
                        pointFormat: `<tr>
                        <th>
                            <svg width="20" height="10">
                            <path d="M 5 5 L 13 5" stroke="{series.color}"
                                stroke-width="5"
                                stroke-linecap="round" />
                            </svg>
                            {series.name}
                        </th>
                        <td>{point.y}</td>
                    </tr>`
                    }
                }}
                arearange={{
                    fillOpacity: 0.3,
                    lineWidth: 0,
                    marker: {
                        enabled: false,
                        states: {
                            hover: {
                                enabled: false
                            }
                        }
                    },
                    states: {
                        hover: {
                            lineWidth: 0
                        }
                    },
                    tooltip: {
                        pointFormat: `<tr class="standard-deviation-row">
                        <th>± 2 SD</th>
                        <td>{point.low} - {point.high}</td>
                    </tr>`
                    }
                }}
            />
            <Exporting
                csv={{
                    dateFormat: '%y-%m'
                }}
            />
            <Accessibility />
            <LineSeries
                name="Boys median"
                options={{
                    dataMapping: {
                        y: 'boysMedian'
                    },
                    zIndex: 1
                }}
            />
            <AreaRangeSeries
                name="Boys ± 2 SD"
                color="var(--highcharts-color-0)"
                options={{
                    dataMapping: {
                        low: 'boysLow',
                        high: 'boysHigh'
                    },
                    zIndex: 0
                }}
            />
            <LineSeries
                name="Girls median"
                color="#fa4b42"
                options={{
                    dataMapping: {
                        y: 'girlsMedian'
                    },
                    zIndex: 1
                }}
            />
            <AreaRangeSeries
                name="Girls ± 2 SD"
                color="#fa4b42"
                options={{
                    dataMapping: {
                        low: 'girlsLow',
                        high: 'girlsHigh'
                    },
                    zIndex: 0
                }}
            />
        </Chart>
    );
}
