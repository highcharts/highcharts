import { useEffect, useState } from 'react';
import type { SeriesData } from '../types';

export function useChartData() {
    const [data, setData] = useState<SeriesData | null>(null);

    // Load the dataset
    useEffect(() => {
        let cancelled = false;

        fetch(
            'https://cdn.jsdelivr.net/gh/highcharts/highcharts@a9dcb12aad/samples/data/investment-simulator.json'
        )
            .then(response => response.json())
            .then(result => {
                if (!cancelled) {
                    setData(result);
                }
            })
            .catch(error => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    return data;
}
