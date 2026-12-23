import { useEffect, useState } from 'react';
import type { RenkoSeriesProps } from '@highcharts/react/series/Renko';

export function useChartData() {
    const [linearData, setLinearData] = useState<NonNullable<
        RenkoSeriesProps['data']
    > | null>(null);

    useEffect(() => {
        let cancelled = false;

        fetch('https://www.highcharts.com/samples/data/aapl-c.json')
            .then(response => response.json())
            .then(data => {
                if (!cancelled) {
                    setLinearData(data);
                }
            })
            .catch(error => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    return linearData;
}
