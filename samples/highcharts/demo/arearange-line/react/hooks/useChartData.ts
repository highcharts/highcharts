import { useEffect, useState } from 'react';
import { Highcharts } from '@highcharts/react';

export function useChartData() {
    const [dataTable, setDataTable] = useState<Highcharts.DataTable | null>(
        null
    );

    useEffect(() => {
        let cancelled = false;

        fetch(
            'https://cdn.jsdelivr.net/gh/highcharts/highcharts@180fb2be6b/samples/data/who-height-for-age.csv'
        )
            .then(response => response.text())
            .then(csv => {
                if (!cancelled) {
                    setDataTable(new Highcharts.Data({ csv }).getDataTable());
                }
            })
            .catch(error => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    return dataTable;
}
