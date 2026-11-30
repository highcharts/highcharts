import { useEffect, useState } from 'react';
import { MapsChart, type Highcharts } from '@highcharts/react/Maps';
import { Title, Tooltip } from '@highcharts/react';
import { MapSeries } from '@highcharts/react/series/Map';
import { MapLineSeries } from '@highcharts/react/series/MapLine';
import { MapPointSeries } from '@highcharts/react/series/MapPoint';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function MappointLatlonChart() {
    const [topology, setTopology] = useState<Highcharts.TopoJSON | null>(null);

    useEffect(() => {
        let cancelled = false;
        fetch(
            'https://code.highcharts.com/mapdata/countries/gb/gb-all.topo.json'
        )
            .then((response) => response.json())
            .then((json: Highcharts.TopoJSON) => {
                if (!cancelled) setTopology(json);
            })
            .catch((error) => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    if (!topology) return null;

    return (
        <MapsChart
            options={{
                chart: {
                    map: topology
                },
                mapNavigation: {
                    enabled: true
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>Highmaps basic lat/lon demo</Title>
            <Tooltip
                headerFormat=""
                pointFormat={
                    '<b>{point.name}</b><br>Lat: {point.lat}, Lon: ' +
                    '{point.lon}'
                }
            />
            <Exporting />
            <Accessibility
                description={
                    'Map where city locations have been defined using ' +
                    'latitude/longitude.'
                }
            />
            {/* Use the gb-all map with no data as a basemap */}
            <MapSeries
                name="Great Britain"
                options={{
                    borderColor: '#A0A0A0',
                    nullColor: 'rgba(200, 200, 200, 0.3)',
                    showInLegend: false
                }}
            />
            <MapLineSeries
                name="Separators"
                options={{
                    nullColor: '#707070',
                    showInLegend: false,
                    enableMouseTracking: false,
                    accessibility: {
                        enabled: false
                    }
                }}
            />
            {/* Specify points using lat/lon */}
            <MapPointSeries
                name="Cities"
                color="var(--highcharts-color-1)"
                data={[
                    {
                        name: 'London',
                        lat: 51.507222,
                        lon: -0.1275
                    },
                    {
                        name: 'Birmingham',
                        lat: 52.483056,
                        lon: -1.893611
                    },
                    {
                        name: 'Leeds',
                        lat: 53.799722,
                        lon: -1.549167
                    },
                    {
                        name: 'Glasgow',
                        lat: 55.858,
                        lon: -4.259
                    },
                    {
                        name: 'Sheffield',
                        lat: 53.383611,
                        lon: -1.466944
                    },
                    {
                        name: 'Liverpool',
                        lat: 53.4,
                        lon: -3
                    },
                    {
                        name: 'Bristol',
                        lat: 51.45,
                        lon: -2.583333
                    },
                    {
                        name: 'Belfast',
                        lat: 54.597,
                        lon: -5.93
                    },
                    {
                        name: 'Lerwick',
                        lat: 60.155,
                        lon: -1.145,
                        dataLabels: {
                            align: 'left',
                            x: 5,
                            verticalAlign: 'middle'
                        }
                    }
                ]}
                options={{
                    accessibility: {
                        point: {
                            valueDescriptionFormat:
                                '{xDescription}. Lat: ' +
                                '{point.lat:.2f}, lon: {point.lon:.2f}.'
                        }
                    }
                }}
            />
        </MapsChart>
    );
}
