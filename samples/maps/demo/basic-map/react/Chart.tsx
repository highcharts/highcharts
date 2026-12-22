import { useEffect, useState } from 'react';
import { MapsChart, Highcharts } from '@highcharts/react/Maps';
import { Title, Credits, Tooltip } from '@highcharts/react';
import { MapSeries } from '@highcharts/react/series/Map';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { csv } from './data';

import 'highcharts/es-modules/masters/modules/data.src.js';

export default function BasicMapChart() {
    const [chartData, setChartData] = useState<{
        topology: Highcharts.TopoJSON;
        dataTable: Highcharts.DataTable;
    } | null>(null);

    useEffect(() => {
        let cancelled = false;
        fetch('https://code.highcharts.com/mapdata/custom/world.topo.json')
            .then((response) => response.json())
            .then((topology: Highcharts.TopoJSON) => {
                if (cancelled) return;
                const dataTable = new Highcharts.Data({
                    csv
                }).getDataTable();
                setChartData({ topology, dataTable });
            })
            .catch((error) => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    if (!chartData) return null;

    return (
        <MapsChart
            dataTable={chartData.dataTable}
            options={{
                chart: {
                    map: chartData.topology
                },
                mapNavigation: {
                    enabled: true,
                    buttonOptions: {
                        verticalAlign: 'bottom'
                    }
                },
                colorAxis: {
                    min: 60
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title align="left">Life expectancy by country (2021)</Title>
            <Credits
                href="https://data.worldbank.org"
                mapText=" Data source: The World Bank"
            />
            <Tooltip valueDecimals={1} valueSuffix=" years" />
            <Exporting />
            <Accessibility />
            <MapSeries
                name="Life expectancy"
                options={{
                    // Point properties (countryCode, name and value) are mapped to
                    // columns in the data table
                    dataMapping: {
                        countryCode: 'Country Code',
                        name: 'Country Name',
                        value: '2021'
                    },
                    // The `iso-a3` property in the map topology is used to join with
                    // the `countryCode` of the point properties
                    joinBy: ['iso-a3', 'countryCode'],
                    dataLabels: {
                        enabled: true,
                        format: '{point.value:.0f}',
                        filter: {
                            operator: '>',
                            property: 'labelrank',
                            value: 250
                        },
                        style: {
                            fontWeight: 'normal'
                        }
                    }
                }}
            />
        </MapsChart>
    );
}
