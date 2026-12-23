import { useEffect, useState } from 'react';
import type { LineSeriesProps } from '@highcharts/react/series/Line';

export function useChartData() {
    const [data, setData] = useState<NonNullable<
        LineSeriesProps['data']
    > | null>(null);

    useEffect(() => {
        let cancelled = false;

        // Load the dataset
        fetch('https://demo-live-data.highcharts.com/aapl-c.json')
            .then(response => response.json())
            .then((json: NonNullable<LineSeriesProps['data']>) => {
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
