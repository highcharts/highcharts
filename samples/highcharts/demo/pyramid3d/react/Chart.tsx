import { Chart, Title, PlotOptions } from '@highcharts/react';
import { Pyramid3DSeries } from '@highcharts/react/series/Pyramid3D';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function Pyramid3dChart() {
    return (
        <Chart
            options={{
                chart: {
                    options3d: {
                        enabled: true,
                        alpha: 10,
                        depth: 50,
                        viewDistance: 50
                    }
                }
            }}
        >
            <Title>Highcharts Pyramid3D Chart</Title>
            <PlotOptions
                pyramid3d={{
                    dataLabels: {
                        enabled: true,
                        format: '<b>{point.name}</b> ({point.y:,.0f})',
                        allowOverlap: true,
                        x: 10,
                        y: -5
                    },
                    width: '60%',
                    height: '80%',
                    center: ['50%', '45%']
                }}
            />
            <Exporting />
            <Accessibility />
            <Pyramid3DSeries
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
