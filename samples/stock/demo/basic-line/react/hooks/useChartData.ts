import { useEffect, useState } from 'react';
import type { LineData } from '../types';

export function useChartData() {
    const [data, setData] = useState<LineData | null>(null);

    useEffect(() => {
        let cancelled = false;

        fetch('https://demo-live-data.highcharts.com/aapl-c.json')
            .then(response => response.json())
            .then((json: LineData) => {
                if (!cancelled) {
                    setData(json);
                }
            })
            .catch(error => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    return data;
}
