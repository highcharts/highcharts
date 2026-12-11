import {
    Chart,
    Highcharts,
    Title,
    Subtitle,
    Tooltip,
    XAxis,
    YAxis,
    Legend,
    PlotOptions
} from '@highcharts/react';
import {
    DumbbellSeries,
    type DumbbellSeriesProps
} from '@highcharts/react/series/Dumbbell';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { cardUsage } from './data';

// Define custom SVG symbols for left and right triangles
Highcharts.SVGRenderer.prototype.symbols.triangleLeft = (
    x: number,
    y: number,
    w: number,
    h: number
): Highcharts.SVGPathArray => [
    ['M', x, y + h / 2],
    ['L', x + w, y],
    ['L', x + w, y + h],
    ['Z']
];

Highcharts.SVGRenderer.prototype.symbols.triangleRight = (
    x: number,
    y: number,
    w: number,
    h: number
): Highcharts.SVGPathArray => [
    ['M', x + w, y + h / 2],
    ['L', x, y],
    ['L', x, y + h],
    ['Z']
];

// Process and transform the data for the chart
const data = cardUsage.map((dataPoint) => {
    const isIncrease = dataPoint.previous < dataPoint.current;
    return {
        name: dataPoint.name,
        low: isIncrease ? dataPoint.previous : dataPoint.current,
        high: isIncrease ? dataPoint.current : dataPoint.previous,
        custom: {
            previous: dataPoint.previous,
            current: dataPoint.current
        }
    };
});

// Separate the data into increasing and decreasing series
const increasingData: NonNullable<DumbbellSeriesProps['data']> = [],
    decreasingData: NonNullable<DumbbellSeriesProps['data']> = [];
data.forEach((dataPoint, index) => {
    const isIncrease = dataPoint.custom.previous < dataPoint.custom.current,
        transformedDataPoint = {
            ...dataPoint,
            x: index
        };

    if (isIncrease) {
        increasingData.push(transformedDataPoint);
    } else {
        decreasingData.push(transformedDataPoint);
    }
});

export default function DumbbellMarkersChart() {
    return (
        <Chart inverted containerProps={{ id: 'container' }}>
            <Title>Change in Card Usage</Title>
            <Subtitle>
                Season 21 vs Season 22 <br />
                Top 1000
            </Subtitle>
            <Tooltip
                pointFormat={
                    'Season 21: used in deck by ' +
                    '<strong>{point.custom.previous}</strong> ' +
                    'of 1000 top players<br>' +
                    'Season 22: used in deck by ' +
                    '<strong>{point.custom.current}</strong> ' +
                    'of 1000 top players'
                }
                shared
            />
            <XAxis type="category" opposite />
            <YAxis title={null} />
            <Legend enabled={false} />
            <PlotOptions
                dumbbell={{
                    connectorWidth: 3,
                    marker: {
                        radius: 5,
                        states: {
                            hover: {
                                lineWidth: 0
                            }
                        }
                    },
                    dataLabels: {
                        enabled: true,
                        color: 'contrast',
                        crop: false,
                        overflow: 'allow'
                    }
                }}
            />
            <Exporting />
            <DumbbellSeries
                name="Increase"
                data={increasingData}
                color="var(--highcharts-color-2)"
                options={{
                    marker: {
                        enabled: true,
                        symbol: 'triangleRight'
                    },
                    lowMarker: {
                        enabled: false
                    }
                }}
            />
            <DumbbellSeries
                name="Decrease"
                data={decreasingData}
                color="var(--highcharts-color-5)"
                options={{
                    marker: {
                        enabled: false
                    },
                    lowColor: undefined,
                    lowMarker: {
                        enabled: true,
                        symbol: 'triangleLeft'
                    }
                }}
            />
        </Chart>
    );
}
