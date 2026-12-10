import {
    Chart,
    Title,
    Subtitle,
    PlotOptions,
    XAxis,
    YAxis,
    Tooltip
} from '@highcharts/react';
import { ColumnSeries } from '@highcharts/react/series/Column';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/highcharts-3d.src.js';

export default function ColumnNullValuesChart() {
    return (
        <Chart
            options={{
                chart: {
                    options3d: {
                        enabled: true,
                        alpha: 10,
                        beta: 25,
                        depth: 70
                    }
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>External trade in goods by country, Norway 2023</Title>
            <Subtitle>
                Source:{' '}
                <a
                    href="https://www.ssb.no/en/statbank/table/08804/"
                    target="_blank"
                >
                    SSB
                </a>
            </Subtitle>
            <PlotOptions column={{ depth: 25 }} />
            <XAxis
                type="category"
                labels={{ skew3d: true, style: { fontSize: '16px' } }}
            />
            <YAxis title={{ margin: 20 }}>NOK (million)</YAxis>
            <Tooltip valueSuffix=" MNOK" />
            <Exporting />
            <Accessibility />
            <ColumnSeries
                name="Total imports"
                data={[
                    ['Belgium', 21956],
                    ['China', 114358],
                    ['Denmark', 47726],
                    ['Falkland Islands', 0],
                    ['Germany', 116128],
                    ['Netherlands', 48957],
                    ['Russia', 3046],
                    ['Sweden', 110695],
                    ['Turkey', 10399],
                    ['United States', 76285],
                    ['Unspecified', null],
                    ['Vietnam', 10014]
                ]}
            />
        </Chart>
    );
}
