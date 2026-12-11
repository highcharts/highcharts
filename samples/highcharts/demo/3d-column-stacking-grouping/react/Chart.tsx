import {
    Chart,
    Title,
    XAxis,
    YAxis,
    Tooltip,
    PlotOptions
} from '@highcharts/react';
import { ColumnSeries } from '@highcharts/react/series/Column';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/highcharts-3d.src.js';

// Data retrieved from https://yearbook.enerdata.net/electricity/world-electricity-production-statistics.html
export default function ColumnStackingGroupingChart() {
    return (
        <Chart
            options={{
                chart: {
                    options3d: {
                        enabled: true,
                        alpha: 15,
                        beta: 15,
                        viewDistance: 25,
                        depth: 40
                    }
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>
                Electricity production in countries, grouped by continent
            </Title>
            <XAxis
                labels={{
                    skew3d: true,
                    style: {
                        fontSize: '16px'
                    }
                }}
            />
            <YAxis
                allowDecimals={false}
                min={0}
                title={{
                    skew3d: true,
                    style: {
                        fontSize: '16px'
                    }
                }}
            >
                TWh
            </YAxis>
            <Tooltip>
                <div data-hc-option="headerFormat">
                    <b>{'{point.key}'}</b>
                    <br />
                </div>
                <div data-hc-option="pointFormat">
                    <span style={{ color: '{series.color}' }}>{'\u25CF'}</span>
                    {' {series.name}: {point.y} / {point.stackTotal}'}
                </div>
            </Tooltip>
            <PlotOptions
                series={{
                    pointStart: 2018
                }}
                column={{
                    stacking: 'normal',
                    depth: 40
                }}
            />
            <Exporting />
            <Accessibility />
            <ColumnSeries
                name="South Korea"
                data={[590, 582, 571, 606, 625]}
                options={{ stack: 'Asia' }}
            />
            <ColumnSeries
                name="Germany"
                data={[643, 612, 572, 588, 578]}
                options={{ stack: 'Europe' }}
            />
            <ColumnSeries
                name="Saudi Arabia"
                data={[378, 367, 363, 408, 433]}
                options={{ stack: 'Asia' }}
            />
            <ColumnSeries
                name="France"
                data={[582, 571, 533, 555, 473]}
                options={{ stack: 'Europe' }}
            />
        </Chart>
    );
}
