import { Chart, Title, Tooltip, YAxis, XAxis } from '@highcharts/react';
import { ColumnSeries } from '@highcharts/react/series/Column';
import { LineSeries } from '@highcharts/react/series/Line';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { columnData, lineData } from './data';

export default function ComboDataResolutionChart() {
    return (
        <Chart containerProps={{ id: 'container' }}>
            <Title>Global temperature changes from 1880 to 2021</Title>
            <Tooltip valueSuffix="°C" valueDecimals={2} />
            <YAxis
                accessibility={{
                    description: 'temperature'
                }}
                minPadding={0}
                maxPadding={0}
                labels={{
                    format: '{value:.1f}°C'
                }}
            >
                Temp anomaly (compared to 1951-1980 avg.)
            </YAxis>
            <XAxis endOnTick type="datetime" />
            <Exporting />
            <Accessibility
                description={`
                A chart of global temperature change from 1880 to 2021.
                It employs two series, one column and one line,
                to convey the same data at different resolutions.
                There is only one column per thirty years,
                but the line series have a datapoint per year.
                `}
            />
            <ColumnSeries
                name="Mean per thirty years"
                data={columnData}
                options={{
                    pointRange: 30 * 365 * 24 * 36e5,
                    groupPadding: 0,
                    pointPadding: 0,
                    pointPlacement: -0.5,
                    tooltip: {
                        // Subtract 30 years from the year to get the start of the period
                        headerFormat:
                            '<span style="font-size: 0.8em;">' +
                            '{subtract (point.x:%Y) 30} - {point.x:%Y}</span><br>'
                    }
                }}
            />
            <LineSeries
                name="Annual mean"
                data={lineData}
                options={{
                    accessibility: {
                        description: `
                A data series illustrating the same data as the first,
                but at different time intervals
            `
                    }
                }}
            />
        </Chart>
    );
}
