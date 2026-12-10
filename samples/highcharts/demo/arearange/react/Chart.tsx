import {
    Chart,
    Title,
    Subtitle,
    XAxis,
    YAxis,
    Tooltip,
    Legend
} from '@highcharts/react';
import { AreaRangeSeries } from '@highcharts/react/series/AreaRange';
import { Data } from '@highcharts/react/modules/Data';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

// https://veret.gfi.uib.no/

export default function ArearangeChart() {
    return (
        <Chart
            options={{
                chart: {
                    zooming: {
                        type: 'x'
                    },
                    scrollablePlotArea: {
                        minWidth: 600,
                        scrollPositionX: 1
                    },
                    spacingBottom: 22
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title align="left">Temperature variation by day</Title>
            <Subtitle align="left">
                Source:{' '}
                <a href="https://veret.gfi.uib.no/" target="_blank">
                    Universitetet i Bergen
                </a>
            </Subtitle>
            <XAxis
                type="datetime"
                crosshair
                accessibility={{
                    rangeDescription: 'Range: Jan 1st 2023 to Jan 1st 2024.'
                }}
            />
            <YAxis title={{ text: null }} />
            <Tooltip fixed shared valueSuffix="°C" xDateFormat="%A, %b %e" />
            <Legend enabled={false} />
            <Data
                csvURL="https://cdn.jsdelivr.net/gh/highcharts/highcharts@b99fc27c/samples/data/temp-florida-bergen-2023.csv"
                beforeParse={function (csv) {
                    return csv.replace(/\n\n/g, '\n');
                }}
            />
            <Exporting />
            <Accessibility />
            <AreaRangeSeries
                name="Temperatures"
                color={{
                    linearGradient: {
                        x1: 0,
                        x2: 0,
                        y1: 0,
                        y2: 1
                    },
                    stops: [
                        [0, '#ff6666'],
                        [1, '#6666ff']
                    ]
                }}
            />
        </Chart>
    );
}
