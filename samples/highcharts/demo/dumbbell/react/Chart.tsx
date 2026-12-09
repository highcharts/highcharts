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
import { lifeExpectancy } from './data';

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
                data={lifeExpectancy}
            />
        </Chart>
    );
}
