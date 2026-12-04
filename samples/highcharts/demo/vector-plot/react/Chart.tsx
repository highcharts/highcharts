import { Chart, Title, XAxis, YAxis } from '@highcharts/react';
import { VectorSeries } from '@highcharts/react/series/Vector';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { vectorData } from './data';

export default function VectorPlotChart() {
    return (
        <Chart containerProps={{ id: 'container' }}>
            <Title>Highcharts Vector plot</Title>
            <XAxis min={0} max={100} gridLineWidth={1} />
            <YAxis min={0} max={100} />
            <Exporting />
            <Accessibility />
            <VectorSeries
                name="Sample vector field"
                color="var(--highcharts-color-1)"
                data={vectorData}
            />
        </Chart>
    );
}
