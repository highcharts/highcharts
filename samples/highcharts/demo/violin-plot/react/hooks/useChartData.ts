import { useEffect, useState } from 'react';
import { Highcharts } from '@highcharts/react';
import type { ViolinSeriesData } from '../types';
import { processData } from '../utils';

const dataURL =
    'https://cdn.jsdelivr.net/gh/highcharts/highcharts@ef9afb0d0/samples/data/olympic-female-heights-2024.csv';

export function useChartData() {
    const [seriesData, setSeriesData] = useState<ViolinSeriesData | null>(null);

    // Load the CSV data and parse it with the Data module.
    useEffect(() => {
        let cancelled = false;

        fetch(dataURL)
            .then(response => response.text())
            .then(csv => {
                if (cancelled) {
                    return;
                }
                const dataTable = new Highcharts.Data({ csv }).getDataTable();
                setSeriesData(processData(dataTable));
            })
            .catch(error => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    return seriesData;
}
