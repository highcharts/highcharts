import { useEffect, useState } from 'react';
import { MapsChart, type Highcharts } from '@highcharts/react/Maps';
import { Title, Subtitle, Credits, PlotOptions } from '@highcharts/react';
import { MapSeries } from '@highcharts/react/series/Map';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function DistributionChart() {
    const [chartData, setChartData] = useState<{
        world: Highcharts.TopoJSON;
        provinces: Highcharts.GeoJSON;
    } | null>(null);

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            // Load the base world map
            fetch(
                'https://code.highcharts.com/mapdata/custom/world.topo.json'
            ).then((response) => response.json()),
            // Load the map of the Roman provinces
            fetch(
                'https://cdn.jsdelivr.net/gh/klokantech/roman-empire@master/data/provinces.geojson'
            ).then((response) => response.json())
        ])
            .then(
                ([world, provinces]: [
                    Highcharts.TopoJSON,
                    Highcharts.GeoJSON
                ]) => {
                    if (!cancelled) setChartData({ world, provinces });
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
            margin={0}
            options={{
                chart: {
                    map: chartData.provinces
                },
                mapNavigation: {
                    enabled: true,
                    buttonOptions: {
                        align: 'right',
                        alignTo: 'spacingBox',
                        verticalAlign: 'top'
                    }
                },
                mapView: {
                    padding: ['10%', '2%', '2%', 0]
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>The Roman Empire</Title>
            <Subtitle>An example of shapes crossing current borders</Subtitle>
            <Credits
                mapText={
                    '\u00a9 <a href="https://github.com/klokantech/roman-empire">klokantech</a>'
                }
            />
            <PlotOptions
                map={{
                    showInLegend: false
                }}
            />
            <Exporting />
            <Accessibility />
            <MapSeries
                name="World"
                data={[]}
                options={{
                    affectsMapView: false,
                    mapData: chartData.world,
                    borderColor: 'var(--highcharts-background-color, white)',
                    nullColor: '#6a63',
                    accessibility: {
                        exposeAsGroupOnly: true
                    }
                }}
            />
            <MapSeries
                name="Roman empire"
                options={{
                    nullColor: 'rgba(255, 0, 0, 0.5)',
                    borderColor: '#666',
                    dataLabels: {
                        enabled: true,
                        nullFormat: '{point.name}',
                        style: {
                            color: 'var(--highcharts-neutral-color-100, black)'
                        }
                    },
                    accessibility: {
                        point: {
                            valueDescriptionFormat: '{xDescription}.'
                        }
                    }
                }}
            />
        </MapsChart>
    );
}
