import { Chart, Title, PlotOptions, Legend } from '@highcharts/react';
import { PyramidSeries } from '@highcharts/react/series/Pyramid';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function PyramidChart() {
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
                                plotOptions: {
                                    pyramid: {
                                        dataLabels: {
                                            inside: true
                                        },
                                        center: ['50%', '50%'],
                                        width: '100%'
                                    }
                                }
                            }
                        }
                    ]
                }
            }}
        >
            <Title x={-50}>Sales pyramid</Title>
            <PlotOptions
                pyramid={{
                    dataLabels: {
                        enabled: true,
                        format: '<b>{point.name}</b> ({point.y:,.0f})',
                        softConnector: true
                    },
                    center: ['40%', '50%'],
                    width: '80%'
                }}
            />
            <Legend enabled={false} />
            <Exporting />
            <Accessibility />
            <PyramidSeries
                name="Unique users"
                data={[
                    ['Website visits', 15654],
                    ['Downloads', 4064],
                    ['Requested price list', 1987],
                    ['Invoice sent', 976],
                    ['Finalized', 846]
                ]}
            />
        </Chart>
    );
}
