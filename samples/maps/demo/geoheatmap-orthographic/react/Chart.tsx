import { MapsChart } from '@highcharts/react/Maps';
import { Title, Subtitle, Legend } from '@highcharts/react';
import { MapSeries } from '@highcharts/react/series/Map';
import { GeoHeatmapSeries } from '@highcharts/react/series/GeoHeatmap';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { useChartData } from './hooks/useChartData';

export default function GeoheatmapOrthographicChart() {
    const chartData = useChartData();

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
                    maxZoom: 30,
                    projection: {
                        name: 'Orthographic',
                        rotation: [-20, -20]
                    }
                },
                colorAxis: {
                    dataClasses: [
                        {
                            to: 100,
                            color: 'rgba(51,132,51,0.3)'
                        },
                        {
                            from: 100,
                            to: 1e3,
                            color: 'rgba(173,255,91,0.3)'
                        },
                        {
                            from: 1e3,
                            to: 5e3,
                            color: 'rgba(255,173,51,0.3)'
                        },
                        {
                            from: 5e3,
                            color: 'rgba(214,51,51,0.3)'
                        }
                    ]
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title align="left">GeoHeatMap Series Demo</Title>
            <Subtitle align="left">
                Density of Cities in the World by Latitude and Longitude
                <br />
                Data source:{' '}
                <a href="https://github.com/lutangar/cities.json">
                    github.com/lutangar/cities.json
                </a>
            </Subtitle>
            <Legend enabled />
            <Exporting />
            <Accessibility />
            <MapSeries
                name="Orthographic projection"
                options={{
                    states: {
                        inactive: {
                            enabled: false
                        }
                    },
                    accessibility: {
                        exposeAsGroupOnly: true
                    }
                }}
            />
            <GeoHeatmapSeries
                name="GeoHeatMap"
                data={chartData.data}
                options={{
                    borderWidth: 1,
                    borderColor: 'rgba(196, 196, 196, 0.2)',
                    colsize: 10,
                    rowsize: 10
                }}
            />
        </MapsChart>
    );
}
