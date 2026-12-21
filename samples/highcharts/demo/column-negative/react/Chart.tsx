import {
    Chart,
    Title,
    XAxis,
    YAxis,
    Credits,
    PlotOptions,
    Tooltip
} from '@highcharts/react';
import { ColumnSeries } from '@highcharts/react/series/Column';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function ColumnNegativeChart() {
    return (
        <Chart containerProps={{ id: 'container' }}>
            <Title>Column chart with negative values</Title>
            <XAxis categories={['2021', '2022', '2023', '2024', '2025']} />
            <YAxis>Budget surplus ($ thousand)</YAxis>
            <Credits enabled={false} />
            <PlotOptions column={{ borderRadius: '25%' }} />
            <Tooltip>
                <div data-hc-option="headerFormat">
                    <span style={{ fontSize: '11px' }}>{'{series.name}'}</span>
                    <br />
                </div>
                <div data-hc-option="pointFormat">
                    {'${point.y}k'}
                    <br />
                </div>
            </Tooltip>
            <Exporting />
            <Accessibility />
            <ColumnSeries
                name="New York branch"
                data={[47, 32, -30, -21, 18]}
            />
            <ColumnSeries name="Chicago branch" data={[33, 32, 35, 11, 4]} />
            <ColumnSeries name="Scranton branch" data={[53, -92, 43, 22, 51]} />
        </Chart>
    );
}
