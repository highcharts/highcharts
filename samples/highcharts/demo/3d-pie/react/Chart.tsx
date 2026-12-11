import {
    Chart,
    Title,
    Subtitle,
    Tooltip,
    PlotOptions
} from '@highcharts/react';
import { PieSeries } from '@highcharts/react/series/Pie';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/highcharts-3d.src.js';

export default function PieChart() {
    return (
        <Chart
            options={{
                chart: {
                    options3d: {
                        enabled: true,
                        alpha: 45,
                        beta: 0
                    }
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>Global smartphone shipments market share, Q1 2022</Title>
            <Subtitle>
                Source:{' '}
                <a
                    href="https://www.counterpointresearch.com/global-smartphone-share/"
                    target="_blank"
                >
                    Counterpoint Research
                </a>
            </Subtitle>
            <Tooltip pointFormat="{series.name}: <b>{point.percentage:.1f}%</b>" />
            <PlotOptions
                pie={{
                    allowPointSelect: true,
                    cursor: 'pointer',
                    depth: 35,
                    dataLabels: {
                        enabled: true,
                        format: '{point.name}'
                    }
                }}
            />
            <Exporting />
            <Accessibility point={{ valueSuffix: '%' }} />
            <PieSeries
                name="Share"
                data={[
                    ['Samsung', 23],
                    ['Apple', 18],
                    {
                        name: 'Xiaomi',
                        y: 12,
                        sliced: true,
                        selected: true
                    },
                    ['Oppo*', 9],
                    ['Vivo', 8],
                    ['Others', 30]
                ]}
            />
        </Chart>
    );
}
