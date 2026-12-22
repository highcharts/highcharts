import { useEffect, useState } from 'react';
import type { Highcharts } from '@highcharts/react';
import type { ChartData, NordicTopology } from '../types';

export function useChartData() {
    const [chartData, setChartData] = useState<ChartData | null>(null);

    useEffect(() => {
        let cancelled = false;

        fetch(
            'https://code.highcharts.com/mapdata/custom/nordic-countries-core.topo.json'
        )
            .then(response => response.json())
            .then(async (nordicTopology: NordicTopology) => {
                const topologies: Record<string, Highcharts.TopoJSON> = {};
                await Promise.all(
                    nordicTopology.objects.default.geometries.map(
                        async geometry => {
                            const key = geometry.properties['hc-key'];
                            topologies[key] = await fetch(
                                'https://code.highcharts.com/mapdata/' +
                                    `countries/${key}/${key}-all.topo.json`
                            ).then(response => response.json());
                        }
                    )
                );
                if (!cancelled) {
                    setChartData({ nordicTopology, topologies });
                }
            })
            .catch(error => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    return chartData;
}
