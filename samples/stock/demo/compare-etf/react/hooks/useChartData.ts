import { useEffect, useState } from 'react';
import type { EtfData } from '../types';

export function useChartData() {
    const [data, setData] = useState<EtfData | null>(null);

    useEffect(() => {
        let cancelled = false;

        fetch(
            'https://cdn.jsdelivr.net/gh/highcharts/highcharts@25f540deda/samples/data/etfs.json'
        )
            .then(response => response.json())
            .then((result: EtfData) => {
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
