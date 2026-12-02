import { useEffect, useState } from 'react';
import { MapsChart, type Highcharts } from '@highcharts/react/Maps';
import { Title, Subtitle, Legend } from '@highcharts/react';
import { MapSeries } from '@highcharts/react/series/Map';
import {
    MapBubbleSeries,
    type MapBubbleSeriesProps
} from '@highcharts/react/series/MapBubble';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function MapBubbleChart() {
    const [chartData, setChartData] = useState<{
        topology: Highcharts.TopoJSON;
        data: NonNullable<MapBubbleSeriesProps['data']>;
    } | null>(null);

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            fetch(
                'https://code.highcharts.com/mapdata/custom/world.topo.json'
            ).then((response) => response.json()),
            fetch(
                'https://www.highcharts.com/samples/data/world-population.json'
            ).then((response) => response.json())
        ])
            .then(
                ([topology, data]: [
                    Highcharts.TopoJSON,
                    NonNullable<MapBubbleSeriesProps['data']>
                ]) => {
                    if (!cancelled) setChartData({ topology, data });
                }
            )
            .catch((error) => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    if (!chartData) return null;

    return (
        <MapsChart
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
                mapView: {
                    fitToGeometry: {
                        type: 'MultiPoint',
                        coordinates: [
                            // Alaska west
                            [-164, 54],
                            // Greenland north
                            [-35, 84],
                            // New Zealand east
                            [179, -38],
                            // Chile south
                            [-68, -55]
                        ]
                    }
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>World population 2016 by country</Title>
            <Subtitle>Demo of Highcharts map with bubbles</Subtitle>
            <Legend enabled={false} />
            <Exporting />
            <Accessibility
                description={
                    'We see how China and India by far are the ' +
                    'countries with the largest population.'
                }
            />
            <MapSeries
                name="Countries"
                color="#E0E0E0"
                options={{
                    enableMouseTracking: false
                }}
            />
            <MapBubbleSeries
                name="Population 2016"
                data={chartData.data}
                options={{
                    joinBy: ['iso-a3', 'code3'],
                    minSize: 4,
                    maxSize: '12%',
                    tooltip: {
                        pointFormat:
                            '{point.properties.hc-a2}: {point.z} thousands'
                    }
                }}
            />
        </MapsChart>
    );
}
