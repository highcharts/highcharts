import {
    Chart,
    Highcharts,
    Title,
    XAxis,
    YAxis,
    PlotOptions
} from '@highcharts/react';
import { ScatterSeries } from '@highcharts/react/series/Scatter';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { getTestData } from './utils';

// Make all the colors semi-transparent so we can see overlapping dots
const colors = Highcharts.getOptions().colors?.map((color) =>
    Highcharts.color(color).setOpacity(0.5).get()
);

export default function ScatterJitterChart() {
    return (
        <Chart colors={colors} containerProps={{ id: 'container' }}>
            <Title>Scatter chart with jitter</Title>
            <XAxis categories={['Run 1', 'Run 2', 'Run 3', 'Run 4', 'Run 5']} />
            <YAxis>Measurements</YAxis>
            <PlotOptions
                scatter={{
                    showInLegend: false,
                    jitter: {
                        x: 0.24,
                        y: 0
                    },
                    marker: {
                        radius: 2,
                        symbol: 'circle'
                    },
                    tooltip: {
                        pointFormat: 'Measurement: {point.y:.3f}'
                    }
                }}
            />
            <Exporting />
            <Accessibility />
            <ScatterSeries name="Run 1" data={getTestData(0)} />
            <ScatterSeries name="Run 2" data={getTestData(1)} />
            <ScatterSeries name="Run 3" data={getTestData(2)} />
            <ScatterSeries name="Run 4" data={getTestData(3)} />
            <ScatterSeries name="Run 5" data={getTestData(4)} />
        </Chart>
    );
}
