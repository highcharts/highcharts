import { Chart, Title, YAxis, XAxis, Tooltip, Legend } from '@highcharts/react';
import { HeatmapSeries } from '@highcharts/react/series/Heatmap';
import { data } from './data';

export default function HeatmapInterpolationChart() {
    return (
        <Chart
            height="100%"
            options={{
                chart: {
                    plotBackgroundImage:
                        'https://www.highcharts.com/samples/graphics/example-screenshot.png'
                },
                colorAxis: {
                    stops: [
                        [0.0, 'rgba(68, 1, 84, 0)'],
                        [0.1, 'rgba(68, 1, 84, 0.5)'],
                        [0.25, 'rgba(59, 82, 139, 0.6)'],
                        [0.5, 'rgba(33, 145, 140, 0.7)'],
                        [0.75, 'rgba(94, 201, 98, 0.8)'],
                        [1.0, 'rgba(253, 231, 37, 0.9)']
                    ]
                },
                responsive: {
                    rules: [
                        {
                            condition: {
                                minWidth: 600
                            },
                            chartOptions: {
                                chart: {
                                    height: 550
                                }
                            }
                        }
                    ]
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>
                Interpolated heatmap image displaying user activity on a website
            </Title>
            <YAxis
                title={{ text: undefined }}
                endOnTick={false}
                visible={false}
                minPadding={0}
                maxPadding={0}
            />
            <XAxis visible={false} margin={0} minPadding={0} maxPadding={0} />
            <Tooltip
                useHTML={false}
                pointFormat="{point.value:.0f} interactions in this region"
            />
            <Legend title={{ text: 'User interactions per region' }} />
            <HeatmapSeries
                name="User activity"
                data={data}
                options={{ interpolation: true }}
            />
        </Chart>
    );
}
