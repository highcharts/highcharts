import { useEffect, useState } from 'react';
import {
    Chart,
    Highcharts,
    Title,
    XAxis,
    YAxis,
    Legend,
    Tooltip,
    PlotOptions
} from '@highcharts/react';
import { BoxPlotSeries } from '@highcharts/react/series/BoxPlot';
import { PolygonSeries } from '@highcharts/react/series/Polygon';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import type { ViolinSeriesData } from './types';
import { processData } from './utils';

import 'highcharts/es-modules/masters/modules/data.src.js';
import 'highcharts/es-modules/masters/themes/adaptive.src.js';

const dataURL =
    'https://cdn.jsdelivr.net/gh/highcharts/highcharts@ef9afb0d0/samples/data/olympic-female-heights-2024.csv';

export default function ViolinPlotChart() {
    const [seriesData, setSeriesData] = useState<ViolinSeriesData | null>(null);

    // Load the CSV data and parse it with the Data module.
    useEffect(() => {
        let cancelled = false;

        fetch(dataURL)
            .then((response) => response.text())
            .then((csv) => {
                if (cancelled) return;
                const dataTable = new Highcharts.Data({ csv }).getDataTable();
                setSeriesData(processData(dataTable));
            })
            .catch((error) => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    if (!seriesData) return null;

    const { categories, polygonSeries, boxplotData } = seriesData;

    // Render the violin plot out of multiple polygon series (the density shapes)
    // and a boxplot series (the five-number summary)
    return (
        <Chart
            options={{ chart: { spacingBottom: 30 } }}
            containerProps={{ id: 'container' }}
        >
            <Title>
                Height distribution of female athletes at the 2024 Olympics
            </Title>
            <XAxis
                categories={categories}
                lineWidth={0}
                // Highlight the hovered category
                crosshair
            />
            <YAxis
                title={{ text: null }}
                gridLineDashStyle="Dash"
                labels={{ format: '{value} cm', style: { fontSize: '10px' } }}
                startOnTick={false}
                endOnTick={false}
            />
            <Legend enabled={false} />
            {/* Since the polygon series have disabled mouse tracking, the
                tooltip is only triggered by the boxplot points. */}
            <Tooltip padding={12} shared>
                {`
                <div class="violin-tooltip">
                    <span class="violin-tooltip-header"
                        style="color: var(--highcharts-color-{point.index})">
                        {point.name}
                    </span>
                    <table class="violin-tooltip-table">
                        <tr>
                            <th>Max:</th>
                            <td>{high:.0f} cm</td>
                        </tr>
                        <tr>
                            <th>Q3:</th>
                            <td>{q3:.0f} cm</td>
                        </tr>
                        <tr class="median-row">
                            <th>Median:</th>
                            <td>{median:.0f} cm</td>
                        </tr>
                        <tr>
                            <th>Q1:</th>
                            <td>{q1:.0f} cm</td>
                        </tr>
                        <tr>
                            <th>Min:</th>
                            <td>{low:.0f} cm</td>
                        </tr>
                    </table>
                </div>
            `}
            </Tooltip>
            <PlotOptions
                series={{ states: { inactive: { enabled: false } } }}
                polygon={{
                    enableMouseTracking: false,
                    fillOpacity: 0.5,
                    marker: { enabled: false },
                    lineWidth: 1
                }}
                boxplot={{
                    pointWidth: 8,
                    color: '#333',
                    fillColor: '#333',
                    medianColor: '#fff',
                    borderRadius: 4
                }}
            />
            <Exporting />
            <Accessibility
                description={
                    'A violin plot showing the height distribution of female ' +
                    'athletes at the 2024 Olympics across multiple sports. The ' +
                    'plot features a density shape for each sport, overlaid ' +
                    'with statistical markers indicating the minimum, first ' +
                    'quartile, median, third quartile, and maximum heights.'
                }
            />
            {polygonSeries.map(({ name, data, stat }) => (
                <PolygonSeries
                    key={name}
                    name={name}
                    data={data}
                    options={{ custom: { stat } }}
                />
            ))}
            <BoxPlotSeries name="Statistics" data={boxplotData} />
        </Chart>
    );
}
