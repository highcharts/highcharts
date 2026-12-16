import { useEffect, useState } from 'react';
import type {
    HollowCandlestickSeriesProps
} from '@highcharts/react/series/HollowCandlestick';

export function useChartData() {
    const [data, setData] = useState<NonNullable<
        HollowCandlestickSeriesProps['data']
    > | null>(null);

    useEffect(() => {
        let cancelled = false;

        // Load the dataset
        fetch('https://demo-live-data.highcharts.com/aapl-ohlcv.json')
            .then(response => response.json())
            .then(json => {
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
