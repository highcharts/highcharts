import { useEffect, useState } from 'react';
import { MapsChart, type Highcharts } from '@highcharts/react/Maps';
import { Title, Subtitle, Tooltip, PlotOptions } from '@highcharts/react';
import { MapSeries } from '@highcharts/react/series/Map';
import {
    MapPointSeries,
    type MapPointSeriesProps
} from '@highcharts/react/series/MapPoint';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/modules/marker-clusters.src.js';
import 'highcharts/es-modules/masters/modules/coloraxis.src.js';

export default function MarkerClustersChart() {
    const [chartData, setChartData] = useState<{
        topology: Highcharts.TopoJSON;
        data: NonNullable<MapPointSeriesProps['data']>;
    } | null>(null);

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            fetch(
                'https://code.highcharts.com/mapdata/custom/europe.topo.json'
            ).then((response) => response.json()),
            fetch(
                'https://www.highcharts.com/samples/data/european-train-stations-near-airports.json'
            ).then((response) => response.json())
        ])
            .then(
                ([topology, data]: [
                    Highcharts.TopoJSON,
                    NonNullable<MapPointSeriesProps['data']>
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
                    enabled: true
                },
                colorAxis: {
                    min: 0,
                    max: 20
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title align="left">European Train Stations Near Airports</Title>
            <Subtitle align="left">
                Source:{' '}
                <a href="https://github.com/trainline-eu/stations">
                    github.com/trainline-eu/stations
                </a>
            </Subtitle>
            <Tooltip
                headerFormat=""
                pointFormat={
                    '<b>{point.name}</b><br>Lat: {point.lat:.2f}, Lon: ' +
                    '{point.lon:.2f}'
                }
            />
            <PlotOptions
                mappoint={{
                    cluster: {
                        enabled: true,
                        allowOverlap: false,
                        animation: {
                            duration: 450
                        },
                        layoutAlgorithm: {
                            type: 'grid',
                            gridSize: 70
                        },
                        zones: [
                            {
                                from: 1,
                                to: 4,
                                marker: {
                                    radius: 13
                                }
                            },
                            {
                                from: 5,
                                to: 9,
                                marker: {
                                    radius: 15
                                }
                            },
                            {
                                from: 10,
                                to: 15,
                                marker: {
                                    radius: 17
                                }
                            },
                            {
                                from: 16,
                                to: 20,
                                marker: {
                                    radius: 19
                                }
                            },
                            {
                                from: 21,
                                to: 100,
                                marker: {
                                    radius: 21
                                }
                            }
                        ]
                    }
                }}
            />
            <Accessibility />
            <MapSeries
                name="Europe"
                options={{
                    accessibility: {
                        exposeAsGroupOnly: true
                    },
                    borderColor: '#A0A0A0',
                    nullColor: 'rgba(177, 244, 177, 0.5)',
                    showInLegend: false
                }}
            />
            <MapPointSeries
                name="Cities"
                data={chartData.data}
                color="var(--highcharts-color-5)"
                options={{
                    enableMouseTracking: true,
                    accessibility: {
                        point: {
                            descriptionFormat:
                                '{#if isCluster}' +
                                'Grouping of {clusterPointsAmount} points.' +
                                '{else}' +
                                '{name}, country code: {country}.' +
                                '{/if}'
                        }
                    },
                    colorKey: 'clusterPointsAmount',
                    marker: {
                        lineWidth: 1,
                        lineColor: '#fff',
                        symbol: 'mapmarker',
                        radius: 8
                    },
                    dataLabels: {
                        verticalAlign: 'top'
                    }
                }}
            />
        </MapsChart>
    );
}
