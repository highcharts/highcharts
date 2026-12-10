import {
    Chart,
    Highcharts,
    Title,
    Subtitle,
    XAxis,
    YAxis,
    Legend,
    Tooltip
} from '@highcharts/react';
import { PolygonSeries } from '@highcharts/react/series/Polygon';
import { ScatterSeries } from '@highcharts/react/series/Scatter';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { observations } from './data';

export default function PolygonChart() {
    return (
        <Chart
            options={{
                responsive: {
                    rules: [
                        {
                            condition: {
                                maxWidth: 500
                            },
                            chartOptions: {
                                legend: {
                                    align: 'center',
                                    layout: 'horizontal',
                                    verticalAlign: 'bottom'
                                }
                            }
                        }
                    ]
                }
            }}
        >
            <Title>Average height and weight for men by country</Title>
            <Subtitle>
                Source:{' '}
                <a
                    href="https://www.worlddata.info/average-bodyheight.php"
                    target="_blank"
                >
                    WorldData
                </a>
            </Subtitle>
            <XAxis gridLineWidth={1} startOnTick endOnTick>
                Height (cm)
            </XAxis>
            <YAxis>Weight (kg)</YAxis>
            <Legend layout="vertical" align="right" verticalAlign="middle" />
            <Tooltip>
                <div data-hc-option="headerFormat">
                    <b>{'{point.key}'}</b>
                    <br />
                </div>
                <div data-hc-option="pointFormat">
                    {'{point.x} cm, {point.y} kg'}
                </div>
            </Tooltip>
            <Exporting />
            <Accessibility />
            <PolygonSeries
                name="Target"
                data={[
                    [163, 42],
                    [162, 46],
                    [162, 55],
                    [163, 64],
                    [164, 70],
                    [170, 90],
                    [181, 100],
                    [182, 90],
                    [173, 52],
                    [166, 45]
                ]}
                color={Highcharts.color(Highcharts.getOptions().colors![0])
                    .setOpacity(0.5)
                    .get()}
                options={{
                    enableMouseTracking: false,
                    accessibility: {
                        exposeAsGroupOnly: true,
                        description:
                            'Target ranges in an upwards trending diagonal from ' +
                            '161 to 182 on the x axis, and 42 to 100 on the y axis.'
                    }
                }}
            />
            <ScatterSeries
                name="Observations"
                color="var(--highcharts-color-0)"
                data={observations}
            />
        </Chart>
    );
}
