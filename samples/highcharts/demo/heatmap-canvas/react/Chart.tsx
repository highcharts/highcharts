import { useEffect, useState } from 'react';
import {
    Chart,
    Highcharts,
    Title,
    Subtitle,
    XAxis,
    YAxis
} from '@highcharts/react';
import { HeatmapSeries } from '@highcharts/react/series/Heatmap';
import { Exporting } from '@highcharts/react/modules/Exporting';
import 'highcharts/es-modules/masters/modules/boost-canvas.src.js';
import { Boost } from '@highcharts/react/modules/Boost';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/modules/data.src.js';

export default function HeatmapCanvasChart() {
    const [dataTable, setDataTable] = useState<Highcharts.DataTable | null>(
        null
    );

    useEffect(() => {
        let cancelled = false;
        fetch(
            // Source: https://p.vikjavev.no/ver/highcharts-demos/heatmap.csv.php?year=2025
            'https://cdn.jsdelivr.net/gh/highcharts/highcharts@5cd39e6abf/samples/data/large-heatmap.csv'
        )
            .then((res) => res.text())
            .then((csv) => {
                if (cancelled) return;
                setDataTable(new Highcharts.Data({ csv }).getDataTable());
            })
            .catch((error) => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    if (!dataTable) return null;

    return (
        <Chart
            dataTable={dataTable}
            options={{
                colorAxis: {
                    stops: [
                        [0, '#3060cf'],
                        [0.5, 'var(--highcharts-background-color)'],
                        [0.9, '#fe6a35'],
                        [1, '#c4463a']
                    ],
                    min: -15,
                    max: 25,
                    startOnTick: false,
                    endOnTick: false,
                    labels: {
                        format: '{value}℃'
                    }
                }
            }}
        >
            <Title align="left" x={40}>
                Large heatmap
            </Title>
            <Subtitle align="left" x={40}>
                Temperature variation by day and hour through 2025
            </Subtitle>
            <XAxis
                type="datetime"
                min="2025-01-01"
                max="2025-12-31 23:59:59"
                labels={{
                    align: 'left',
                    x: 5,
                    y: 14,
                    format: '{value:%B}' // long month
                }}
                showLastLabel={false}
                tickLength={16}
            />
            <YAxis
                title={{
                    text: null
                }}
                labels={{
                    format: '{value}:00'
                }}
                minPadding={0}
                maxPadding={0}
                startOnTick={false}
                endOnTick={false}
                tickPositions={[0, 6, 12, 18, 24]}
                tickWidth={1}
                min={0}
                max={23}
                reversed
            />
            <Exporting />
            <Boost useGPUTranslations />
            <Accessibility />
            <HeatmapSeries
                options={{
                    dataMapping: {
                        x: 'Date',
                        y: 'Time',
                        value: 'Temperature'
                    },
                    boostThreshold: 100,
                    borderWidth: 0,
                    nullColor: '#EFEFEF',
                    colsize: 24 * 36e5, // One day
                    tooltip: {
                        headerFormat: 'Temperature<br/>',
                        pointFormat:
                            '{point.x:%e %b, %Y} {point.y}:00: ' +
                            '<b>{point.value} ℃</b>'
                    }
                }}
            />
        </Chart>
    );
}
