import { useEffect, useState } from 'react';
import { MapsChart, type Highcharts } from '@highcharts/react/Maps';
import { Title, Tooltip } from '@highcharts/react';
import { MapSeries } from '@highcharts/react/series/Map';
import { MapLineSeries } from '@highcharts/react/series/MapLine';
import { MapPointSeries } from '@highcharts/react/series/MapPoint';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { cities } from './data';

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
                data={cities}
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
