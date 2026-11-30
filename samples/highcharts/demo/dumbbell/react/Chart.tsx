import {
    Chart,
    Legend,
    Subtitle,
    Title,
    Tooltip,
    XAxis,
    YAxis,
    PlotOptions
} from '@highcharts/react';
import { DumbbellSeries } from '@highcharts/react/series/Dumbbell';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/modules/data-sorting.src.js';

export default function DumbbellChart() {
    return (
        <Chart inverted>
            <Legend enabled={false} />
            <Subtitle>
                1970 vs 2021 Source:{' '}
                <a
                    href="https://ec.europa.eu/eurostat/en/web/main/data/database"
                    target="_blank"
                >
                    Eurostat
                </a>
            </Subtitle>
            <Title>Change in Life Expectancy</Title>
            <Tooltip shared />
            <XAxis type="category" />
            <YAxis>Life Expectancy (years)</YAxis>
            <PlotOptions
                dumbbell={{
                    dataSorting: {
                        enabled: true,
                        sortKey: 'low'
                    },
                    lowMarker: {
                        fillColor: 'var(--highcharts-neutral-color-60)'
                    }
                }}
            />
            <Exporting />
            <Accessibility />
            <DumbbellSeries
                name="Life expectancy change"
                data={[
                    {
                        name: 'Austria',
                        low: 70.1,
                        high: 81.3
                    },
                    {
                        name: 'Belgium',
                        low: 71.0,
                        high: 81.9
                    },
                    {
                        name: 'Czechia',
                        low: 69.6,
                        high: 77.4
                    },
                    {
                        name: 'Estonia',
                        low: 70.4,
                        high: 76.9
                    },
                    {
                        name: 'Greece',
                        low: 73.8,
                        high: 80.3
                    },
                    {
                        name: 'Hungary',
                        low: 69.2,
                        high: 74.5
                    },
                    {
                        name: 'Iceland',
                        low: 73.8,
                        high: 83.2
                    },
                    {
                        name: 'Lithuania',
                        low: 71.1,
                        high: 74.5
                    },
                    {
                        name: 'Norway',
                        low: 74.3,
                        high: 83.2
                    },
                    {
                        name: 'Portugal',
                        low: 66.7,
                        high: 81.2
                    },
                    {
                        name: 'Romania',
                        low: 68.2,
                        high: 72.9
                    },
                    {
                        name: 'Slovakia',
                        low: 69.8,
                        high: 74.8
                    },
                    {
                        name: 'Sweden',
                        low: 74.7,
                        high: 83.2
                    },
                    {
                        name: 'Switzerland',
                        low: 73.2,
                        high: 84.0
                    }
                ]}
            />
        </Chart>
    );
}
