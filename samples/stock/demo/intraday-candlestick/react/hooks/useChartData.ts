import { useEffect, useState } from 'react';
import type {
    CandlestickSeriesProps
} from '@highcharts/react/series/Candlestick';

export function useChartData() {
    const [data, setData] = useState<NonNullable<
        CandlestickSeriesProps['data']
    > | null>(null);

    useEffect(() => {
        let cancelled = false;

        // Load the dataset
        fetch('https://www.highcharts.com/samples/data/new-intraday.json')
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
