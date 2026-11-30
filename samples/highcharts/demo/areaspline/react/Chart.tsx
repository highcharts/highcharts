import {
    Chart,
    Title,
    Subtitle,
    Legend,
    XAxis,
    YAxis,
    Tooltip,
    Credits,
    PlotOptions
} from '@highcharts/react';
import { AreaSplineSeries } from '@highcharts/react/series/AreaSpline';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

// Retrieved from https://www.ssb.no/jord-skog-jakt-og-fiskeri/jakt
export default function AreasplineChart() {
    return (
        <Chart containerProps={{ id: 'container' }}>
            <Title>Moose and deer hunting in Norway, 2000 - 2026</Title>
            <Subtitle>
                Source:{' '}
                <a
                    href="https://www.ssb.no/jord-skog-jakt-og-fiskeri/jakt"
                    target="_blank"
                >
                    SSB
                </a>
            </Subtitle>
            <Legend
                layout="vertical"
                align="left"
                verticalAlign="top"
                x={120}
                y={70}
                floating
                borderWidth={1}
                backgroundColor="var(--highcharts-background-color, #ffffff)"
            />
            <XAxis
                // Highlight the last years where moose hunting quickly deminishes
                plotBands={[
                    {
                        from: 2020,
                        to: 2023,
                        color: 'rgba(68, 170, 213, .2)'
                    }
                ]}
            />
            <YAxis>Quantity</YAxis>
            <Tooltip
                shared
                headerFormat="<b>Hunting season starting autumn {point.x}</b><br>"
            />
            <Credits enabled={false} />
            <PlotOptions
                series={{
                    pointStart: 2000
                }}
                areaspline={{
                    fillOpacity: 0.5
                }}
            />
            <Exporting />
            <Accessibility />
            <AreaSplineSeries
                name="Moose"
                data={[
                    38000, 37300, 37892, 38564, 36770, 36026, 34978, 35657,
                    35620, 35971, 36409, 36435, 34643, 34956, 33199, 31136,
                    30835, 31611, 30666, 30319, 31766, 29278, 27487, 26003,
                    26384, 26609
                ]}
            />
            <AreaSplineSeries
                name="Deer"
                data={[
                    22534, 23599, 24533, 25195, 25896, 27635, 29173, 32646,
                    35686, 37709, 39143, 36829, 35031, 36202, 35140, 33718,
                    37773, 42556, 43820, 46445, 50048, 52840, 49452, 52503,
                    54216, 50148
                ]}
            />
        </Chart>
    );
}
