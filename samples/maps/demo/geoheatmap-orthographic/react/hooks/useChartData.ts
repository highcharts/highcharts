import { useEffect, useState } from 'react';
import type { Highcharts } from '@highcharts/react/Maps';
import type {
    GeoHeatmapSeriesProps
} from '@highcharts/react/series/GeoHeatmap';

export function useChartData() {
    const [chartData, setChartData] = useState<{
        topology: Highcharts.TopoJSON;
        data: NonNullable<GeoHeatmapSeriesProps['data']>;
    } | null>(null);

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            fetch(
                'https://code.highcharts.com/mapdata/custom/world.topo.json'
            ).then(response => response.json()),
            fetch(
                'https://cdn.jsdelivr.net/gh/highcharts/highcharts@5c536debb0/samples/data/geoheatmap-cities-dataset.json'
            ).then(response => response.json())
        ])
            .then(
                ([topology, data]: [
                    Highcharts.TopoJSON,
                    NonNullable<GeoHeatmapSeriesProps['data']>
                ]) => {
                    if (!cancelled) {
                        setChartData({ topology, data });
                    }
                }
            )
            .catch(error => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    return chartData;
}
