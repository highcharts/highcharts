import { useEffect, useState } from 'react';
import { getQuarterRange } from '../utils';

export function useChartData() {
    const [chartData, setChartData] = useState<{
        data: number[][];
        minRate: number | null;
        maxRate: number | null;
    } | null>(null);

    useEffect(() => {
        let cancelled = false;

        // Load the dataset
        fetch('https://demo-live-data.highcharts.com/aapl-c.json')
            .then(response => response.json())
            .then((json: number[][]) => {
                if (!cancelled) {
                    setChartData({ data: json, ...getQuarterRange(json) });
                }
            })
            .catch(error => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    return chartData;
}
