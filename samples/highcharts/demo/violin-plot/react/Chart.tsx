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
import type { BoxPlotData, PolygonData, ViolinSeriesData } from './types';
import { generateViolinData } from './utils';

import 'highcharts/es-modules/masters/modules/data.src.js';
import 'highcharts/es-modules/masters/themes/adaptive.src.js';

const dataURL =
    'https://cdn.jsdelivr.net/gh/highcharts/highcharts@ef9afb0d0/samples/data/olympic-female-heights-2024.csv';

// Group the parsed CSV by sport and build the series data.
function processData(dataTable: Highcharts.DataTable): ViolinSeriesData {
    const sports = dataTable.getColumn('sport') as string[],
        heights = dataTable.getColumn('height') as number[],
        groupedData: { [key: string]: number[] } = {};

    for (let i = 0; i < sports.length; i++) {
        const sport = sports[i],
            height = Number(heights[i]);

        if (sport && height) {
            const ucSport = sport.charAt(0).toUpperCase() + sport.slice(1);
            if (!groupedData[ucSport]) {
                groupedData[ucSport] = [];
            }
            groupedData[ucSport].push(height);
        }
    }

    const categories = Object.keys(groupedData),
        sortedDataArrays = categories.map((sport) =>
            groupedData[sport].slice().sort((a, b) => a - b)
        ),
        data = generateViolinData(1, sortedDataArrays),
        xi = data.xiData,
        stats = data.stats;

    // One polygon per sport, tracing the right side up then the left side down
    const polygonSeries = categories.map((sport, i) => {
        const rightSide = xi.map((y, j): [number, number] => [
                data.results[i][j][1],
                y
            ]),
            leftSide = xi
                .map((y, j): [number, number] => [data.results[i][j][0], y])
                .reverse();
        return {
            name: sport,
            data: [...rightSide, ...leftSide] as PolygonData,
            stat: stats[i]
        };
    });

    // One boxplot point per sport
    const boxplotData: BoxPlotData = categories.map((sport, i) => ({
        x: i,
        low: stats[i][0],
        q1: stats[i][1],
        median: stats[i][2],
        q3: stats[i][3],
        high: stats[i][4],
        name: sport
    }));

    return { categories, polygonSeries, boxplotData };
}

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
