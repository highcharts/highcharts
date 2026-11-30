import {
    Chart,
    Title,
    Subtitle,
    Tooltip,
    XAxis,
    YAxis,
    PlotOptions
} from '@highcharts/react';
import { ColumnSeries } from '@highcharts/react/series/Column';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/highcharts-more.src.js';

export default function PolarRadialBarChart() {
    return (
        <Chart
            colors={['#FFD700', '#C0C0C0', '#CD7F32']}
            inverted
            options={{
                chart: {
                    polar: true
                },
                pane: {
                    size: '85%',
                    innerSize: '20%',
                    endAngle: 270
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>Winter Olympic medals per existing country (TOP 5)</Title>
            <Subtitle>
                Source:{' '}
                <a
                    href="https://en.wikipedia.org/wiki/All-time_Olympic_Games_medal_table"
                    target="_blank"
                >
                    Wikipedia
                </a>
            </Subtitle>
            <Tooltip outside useHTML={false} />
            <XAxis
                tickInterval={1}
                labels={{
                    align: 'right',
                    useHTML: true,
                    allowOverlap: true,
                    step: 1,
                    x: -8,
                    y: 3,
                    style: {
                        fontSize: '13px'
                    }
                }}
                lineWidth={0}
                gridLineWidth={0}
                categories={[
                    'Norway <span class="f16"><span id="flag" class="flag no">' +
                        '</span></span>',
                    'United States <span class="f16"><span id="flag" class="flag us">' +
                        '</span></span>',
                    'Germany <span class="f16"><span id="flag" class="flag de">' +
                        '</span></span>',
                    'Austria <span class="f16"><span id="flag" class="flag at">' +
                        '</span></span>',
                    'Canada <span class="f16"><span id="flag" class="flag ca">' +
                        '</span></span>'
                ]}
            />
            <YAxis
                lineWidth={0}
                tickInterval={25}
                reversedStacks={false}
                endOnTick
                showLastLabel
                gridLineWidth={0}
            />
            <PlotOptions
                column={{
                    stacking: 'normal',
                    borderWidth: 0,
                    pointPadding: 0,
                    groupPadding: 0.15,
                    borderRadius: {
                        radius: '50%',
                        where: 'all'
                    }
                }}
            />
            <Exporting />
            <Accessibility />
            <ColumnSeries name="Gold medals" data={[148, 113, 104, 71, 77]} />
            <ColumnSeries name="Silver medals" data={[113, 122, 98, 88, 72]} />
            <ColumnSeries name="Bronze medals" data={[124, 95, 65, 91, 76]} />
        </Chart>
    );
}
