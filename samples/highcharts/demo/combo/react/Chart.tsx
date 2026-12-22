import {
    Chart,
    Highcharts,
    Title,
    XAxis,
    YAxis,
    Tooltip,
    PlotOptions
} from '@highcharts/react';
import { ColumnSeries } from '@highcharts/react/series/Column';
import { LineSeries } from '@highcharts/react/series/Line';
import { PieSeries } from '@highcharts/react/series/Pie';
import { SeriesLabel } from '@highcharts/react/modules/SeriesLabel';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

// Data retrieved from https://www.ssb.no/energi-og-industri/olje-og-gass/statistikk/sal-av-petroleumsprodukt/artikler/auka-sal-av-petroleumsprodukt-til-vegtrafikk
const dataTable = new Highcharts.DataTable({
    columns: {
        Product: [
            'Jet fuel',
            'Duty-free diesel',
            'Petrol',
            'Diesel',
            'Gas oil'
        ],
        2020: [59, 83, 65, 228, 184],
        2021: [24, 79, 72, 240, 167],
        2022: [58, 88, 75, 250, 176],
        Average: [47, 83.33, 70.66, 239.33, 175.66]
    }
});

export default function ComboChart() {
    return (
        <Chart dataTable={dataTable} containerProps={{ id: 'container' }}>
            <Title>Sales of petroleum products March, Norway</Title>
            <XAxis type="category" />
            <YAxis>Million liters</YAxis>
            <Tooltip valueSuffix=" million liters" />
            <PlotOptions
                series={{
                    dataMapping: {
                        name: 'Product'
                    }
                }}
                column={{
                    borderRadius: '25%'
                }}
                pie={{
                    borderRadius: '25%'
                }}
            />
            <SeriesLabel />
            <Exporting />
            <Accessibility />
            <ColumnSeries
                options={{
                    dataMapping: {
                        y: '2020'
                    }
                }}
            />
            <ColumnSeries
                options={{
                    dataMapping: {
                        y: '2021'
                    }
                }}
            />
            <ColumnSeries
                options={{
                    dataMapping: {
                        y: '2022'
                    }
                }}
            />
            <LineSeries
                options={{
                    step: 'center',
                    dataMapping: {
                        y: 'Average'
                    },
                    marker: {
                        lineWidth: 2,
                        lineColor: 'var(--highcharts-color-3)',
                        fillColor: 'var(--highcharts-background-color, white)'
                    }
                }}
            />
            <PieSeries
                name="Total"
                data={[
                    {
                        name: '2020',
                        y: 619,
                        color: 'var(--highcharts-color-0)', // 2020 color
                        dataLabels: {
                            enabled: true,
                            distance: -50,
                            format: '{point.total} M',
                            style: {
                                fontSize: '15px',
                                color: 'var(--highcharts-neutral-color-100, black)'
                            }
                        }
                    },
                    {
                        name: '2021',
                        y: 586,
                        color: 'var(--highcharts-color-1)' // 2021 color
                    },
                    {
                        name: '2022',
                        y: 647,
                        color: 'var(--highcharts-color-2)' // 2022 color
                    }
                ]}
                options={{
                    center: [75, 65],
                    size: 100,
                    innerSize: '70%',
                    showInLegend: false,
                    dataLabels: {
                        enabled: false
                    }
                }}
            />
        </Chart>
    );
}
