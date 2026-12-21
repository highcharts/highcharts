import { useEffect, useState } from 'react';
import { MapsChart, type Highcharts } from '@highcharts/react/Maps';
import { Title } from '@highcharts/react';
import { MapSeries, type MapSeriesProps } from '@highcharts/react/series/Map';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function GeojsonChart() {
    const [geojson, setGeojson] = useState<Highcharts.GeoJSON | null>(null);

    // Prepare random data
    const data: NonNullable<MapSeriesProps['data']> = [
        ['DE.SH', 728],
        ['DE.BE', 710],
        ['DE.MV', 963],
        ['DE.HB', 541],
        ['DE.HH', 622],
        ['DE.RP', 866],
        ['DE.SL', 398],
        ['DE.BY', 785],
        ['DE.SN', 223],
        ['DE.ST', 605],
        ['DE.NW', 237],
        ['DE.BW', 157],
        ['DE.HE', 134],
        ['DE.NI', 136],
        ['DE.TH', 704],
        ['DE.', 361]
    ];

    useEffect(() => {
        let cancelled = false;
        // Load the geojson germany map
        fetch(
            'https://cdn.jsdelivr.net/gh/highcharts/highcharts@v7.0.0/samples/data/germany.geo.json'
        )
            .then((response) => response.json())
            .then((json: Highcharts.GeoJSON) => {
                if (!cancelled) setGeojson(json);
            })
            .catch((error) => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    if (!geojson) return null;

    return (
        <MapsChart
            options={{
                chart: {
                    map: geojson
                },
                mapNavigation: {
                    enabled: true,
                    buttonOptions: {
                        verticalAlign: 'bottom'
                    }
                },
                colorAxis: {
                    tickPixelInterval: 100
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>GeoJSON in Highmaps</Title>
            <Exporting />
            <Accessibility typeDescription="Map of Germany." />
            <MapSeries
                data={data}
                name="Random data"
                options={{
                    keys: ['code_hasc', 'value'],
                    joinBy: 'code_hasc',
                    dataLabels: {
                        enabled: true,
                        format: '{point.properties.postal}'
                    }
                }}
            />
        </MapsChart>
    );
}
