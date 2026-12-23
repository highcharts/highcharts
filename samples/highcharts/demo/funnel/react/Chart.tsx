import { Chart, Title, PlotOptions, Legend } from '@highcharts/react';
import { FunnelSeries } from '@highcharts/react/series/Funnel';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function FunnelChart() {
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
                                    funnel: {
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
            containerProps={{ id: 'container' }}
        >
            <Title>Sales funnel</Title>
            <PlotOptions
                funnel={{
                    dataLabels: {
                        enabled: true,
                        format: '<b>{point.name}</b> ({point.y:,.0f})',
                        softConnector: true
                    },
                    center: ['40%', '50%'],
                    neckWidth: '30%',
                    neckHeight: '25%',
                    width: '80%'
                }}
            />
            <Legend enabled={false} />
            <Exporting />
            <Accessibility />
            <FunnelSeries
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
