import { useEffect, useState } from 'react';
import type {
    AreaSplineSeriesProps
} from '@highcharts/react/series/AreaSpline';

export function useChartData() {
    const [data, setData] = useState<NonNullable<
        AreaSplineSeriesProps['data']
    > | null>(null);

    useEffect(() => {
        let cancelled = false;

        fetch('https://demo-live-data.highcharts.com/aapl-c.json')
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
