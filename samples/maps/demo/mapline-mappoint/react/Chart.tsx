import { useEffect, useState } from 'react';
import { MapsChart, Highcharts } from '@highcharts/react/Maps';
import { Title } from '@highcharts/react';
import { MapSeries } from '@highcharts/react/series/Map';
import { MapLineSeries } from '@highcharts/react/series/MapLine';
import { MapPointSeries } from '@highcharts/react/series/MapPoint';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function MaplineMappointChart() {
    const [chartData, setChartData] = useState<{
        states: ReturnType<typeof Highcharts.geojson>;
        rivers: ReturnType<typeof Highcharts.geojson>;
        cities: ReturnType<typeof Highcharts.geojson>;
    } | null>(null);

    useEffect(() => {
        let cancelled = false;
        fetch(
            'https://cdn.jsdelivr.net/gh/highcharts/highcharts@v7.0.0/samples/data/australia.geo.json'
        )
            .then((response) => response.json())
            .then((geojson: Highcharts.GeoJSON) => {
                if (cancelled) return;

                // Prepare the geojson
                const states = Highcharts.geojson(geojson, 'map'),
                    rivers = Highcharts.geojson(geojson, 'mapline'),
                    cities = Highcharts.geojson(geojson, 'mappoint'),
                    specialCityLabels: Record<
                        string,
                        Highcharts.DataLabelsOptions
                    > = {
                        Melbourne: {
                            align: 'right'
                        },
                        Canberra: {
                            align: 'right',
                            y: -5
                        },
                        Wollongong: {
                            y: 5
                        },
                        Brisbane: {
                            y: -5
                        }
                    };

                // Skip or move some labels to avoid collision
                states.forEach((state) => {
                    // Disable data labels
                    if (
                        state.properties.code_hasc === 'AU.CT' ||
                        state.properties.code_hasc === 'AU.JB'
                    ) {
                        state.dataLabels = {
                            enabled: false
                        };
                    }

                    // Move center for data label
                    if (state.properties.code_hasc === 'AU.SA') {
                        state.middleY = 0.3;
                    }
                    if (state.properties.code_hasc === 'AU.QL') {
                        state.middleY = 0.7;
                    }
                });

                cities.forEach((city) => {
                    if (specialCityLabels[city.name]) {
                        city.dataLabels = specialCityLabels[city.name];
                    }
                });

                setChartData({ states, rivers, cities });
            })
            .catch((error) => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    if (!chartData) return null;

    return (
        <MapsChart
            options={{
                mapNavigation: {
                    enabled: true,
                    buttonOptions: {
                        verticalAlign: 'bottom'
                    }
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>Map with multiple geometry types</Title>
            <Exporting />
            <Accessibility
                point={{
                    valueDescriptionFormat: '{xDescription}.'
                }}
                description={
                    'Map of Australia, showing examples of multiple ' +
                    'geometry types in Highcharts Maps: Map areas (used for ' +
                    'regions), map lines (used for rivers), and map points (used ' +
                    'for cities).'
                }
            />
            <MapSeries
                name="States and territories"
                data={chartData.states}
                color="#8b8a"
                options={{
                    states: {
                        hover: {
                            color: 'var(--highcharts-color-4)'
                        }
                    },
                    dataLabels: {
                        enabled: true,
                        format: '{point.name}',
                        style: {
                            width: '80px', // force line-wrap
                            textTransform: 'uppercase',
                            fontWeight: 'normal',
                            textOutline: 'none',
                            color: 'var(--highcharts-neutral-color-100, black)',
                            opacity: 0.5
                        }
                    },
                    tooltip: {
                        pointFormat: '{point.name}'
                    }
                }}
            />
            <MapLineSeries
                name="Rivers"
                data={chartData.rivers}
                color="#2caffe"
                options={{
                    states: {
                        hover: {
                            lineWidth: 3
                        }
                    },
                    tooltip: {
                        pointFormat: '{point.properties.NAME}'
                    }
                }}
            />
            <MapPointSeries
                name="Cities"
                data={chartData.cities}
                color="black"
                options={{
                    marker: {
                        radius: 2
                    },
                    dataLabels: {
                        align: 'left',
                        verticalAlign: 'middle'
                    },
                    animation: false
                }}
            />
        </MapsChart>
    );
}
