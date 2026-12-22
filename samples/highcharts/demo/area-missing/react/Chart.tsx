import {
    Chart,
    Title,
    Subtitle,
    Legend,
    YAxis,
    PlotOptions,
    Credits
} from '@highcharts/react';
import { AreaSeries } from '@highcharts/react/series/Area';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

// Data retrieved from https://www.ssb.no/statbank/table/10467/
export default function AreaMissingChart() {
    return (
        <Chart containerProps={{ id: 'container' }}>
            <Title>Born persons, by boys' name</Title>
            <Subtitle align="right" verticalAlign="bottom">
                * Missing data for Yasin in 2019
            </Subtitle>
            <Legend
                layout="vertical"
                align="left"
                verticalAlign="top"
                x={150}
                y={60}
                floating
                borderWidth={1}
                backgroundColor="var(--highcharts-background-color, #ffffff)"
            />
            <YAxis>Amount</YAxis>
            <PlotOptions
                series={{
                    pointStart: 2016
                }}
                area={{
                    fillOpacity: 0.5
                }}
            />
            <Credits enabled={false} />
            <Exporting />
            <Accessibility />
            <AreaSeries
                name="Arvid"
                data={[11, 11, 8, 13, 12, 14, 4, 12, 17, 9]}
            />
            <AreaSeries
                name="Yasin"
                data={[10, 10, 8, null, 8, 6, 4, 8, 13, 11]}
            />
        </Chart>
    );
}
