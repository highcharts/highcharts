import { Chart, Title, PlotOptions } from '@highcharts/react';
import { Funnel3DSeries } from '@highcharts/react/series/Funnel3D';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function Funnel3dChart() {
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
            containerProps={{ id: 'container' }}
        >
            <Title>Highcharts Funnel3D Chart</Title>
            <PlotOptions
                funnel3d={{
                    dataLabels: {
                        enabled: true,
                        format: '<b>{point.name}</b> ({point.y:,.0f})',
                        allowOverlap: true,
                        y: 10
                    },
                    neckWidth: '30%',
                    neckHeight: '25%',
                    width: '80%',
                    height: '80%'
                }}
            />
            <Exporting />
            <Accessibility
                screenReaderSection={{
                    beforeChartFormat:
                        '<{headingTagName}>' +
                        '{chartTitle}</{headingTagName}><div>{typeDescription}</div>' +
                        '<div>{chartSubtitle}</div><div>{chartLongdesc}</div>'
                }}
            />
            <Funnel3DSeries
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
