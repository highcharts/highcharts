import { useEffect, useState } from 'react';
import { Highcharts } from '@highcharts/react';

export function useChartData() {
    const [dataTable, setDataTable] = useState<Highcharts.DataTable | null>(
        null
    );

    useEffect(() => {
        let cancelled = false;
        fetch(
            // Source: https://p.vikjavev.no/ver/highcharts-demos/heatmap.csv.php?year=2025
            'https://cdn.jsdelivr.net/gh/highcharts/highcharts@5cd39e6abf/samples/data/large-heatmap.csv'
        )
            .then(res => res.text())
            .then(csv => {
                if (cancelled) {
                    return;
                }
                setDataTable(new Highcharts.Data({ csv }).getDataTable());
            })
            .catch(error => console.error(error));
        return () => {
            cancelled = true;
        };
    }, []);

    return dataTable;
}
