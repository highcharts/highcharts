import { useEffect, useState } from 'react';
import { MapsChart, type Highcharts } from '@highcharts/react/Maps';
import { Title, Subtitle, Legend } from '@highcharts/react';
import { MapSeries } from '@highcharts/react/series/Map';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function AllAreasAsNullChart() {
    const [topology, setTopology] = useState<Highcharts.TopoJSON | null>(null);

    useEffect(() => {
        let cancelled = false;
        fetch('https://code.highcharts.com/mapdata/custom/europe.topo.json')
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
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title align="left">Nordic countries</Title>
            <Subtitle align="left">
                {'Demo of drawing all areas in the map, only highlighting ' +
                    'partial data'}
            </Subtitle>
            <Legend enabled={false} />
            <Exporting />
            <Accessibility
                typeDescription="Map of Europe."
                point={{
                    describeNull: false
                }}
            />
            <MapSeries
                name="Country"
                data={[
                    ['is', 1],
                    ['no', 1],
                    ['se', 1],
                    ['dk', 1],
                    ['fi', 1]
                ]}
                options={{
                    dataLabels: {
                        enabled: true,
                        color: '#FFFFFF',
                        format: '{point.name}',
                        nullFormat: ''
                    },
                    tooltip: {
                        headerFormat: '',
                        pointFormat: '{point.name}'
                    }
                }}
            />
        </MapsChart>
    );
}
