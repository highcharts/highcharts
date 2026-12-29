import {
    Chart,
    Title,
    Subtitle,
    XAxis,
    YAxis,
    PlotOptions
} from '@highcharts/react';
import { ColumnSeries } from '@highcharts/react/series/Column';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function StyledModeColumnChart() {
    return (
        <Chart styledMode>
            <Title>Average weight and BMI in some countries, women</Title>
            <Subtitle>
                Source:{' '}
                <a
                    href="https://www.worlddata.info/average-bodyheight.php"
                    target="_blank"
                >
                    WorldData
                </a>
            </Subtitle>
            <XAxis
                categories={['Tokelau', 'Ireland', 'Italy', 'Timor-Leste']}
            />
            {/* Primary axis */}
            <YAxis className="highcharts-color-0">Weight</YAxis>
            {/* Secondary axis */}
            <YAxis className="highcharts-color-1" opposite>
                BMI
            </YAxis>
            <PlotOptions column={{ borderRadius: 5 }} />
            <Exporting />
            <Accessibility />
            <ColumnSeries
                name="Weight"
                data={[92.5, 73.1, 64.8, 49.0]}
                options={{ tooltip: { valueSuffix: ' kg' } }}
            />
            <ColumnSeries
                name="BMI"
                data={[33.7, 27.1, 24.9, 21.2]}
                options={{ yAxis: 1 }}
            />
        </Chart>
    );
}
