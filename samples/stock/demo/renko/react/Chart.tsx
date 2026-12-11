import { useEffect, useState } from 'react';
import { StockChart } from '@highcharts/react/Stock';
import { Title } from '@highcharts/react';
import 'highcharts/es-modules/masters/modules/stock.src.js';
import {
    RenkoSeries,
    type RenkoSeriesProps
} from '@highcharts/react/series/Renko';
import { Exporting } from '@highcharts/react/modules/Exporting';

export default function RenkoChart() {
    const [linearData, setLinearData] = useState<NonNullable<
        RenkoSeriesProps['data']
    > | null>(null);

    useEffect(() => {
        let cancelled = false;

        fetch('https://www.highcharts.com/samples/data/aapl-c.json')
            .then((response) => response.json())
            .then((data) => {
                if (!cancelled) setLinearData(data);
            })
            .catch((error) => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    if (!linearData) return null;

    return (
        <StockChart>
            <Title>AAPL Stock Price on Renko chart</Title>
            <Exporting />
            <RenkoSeries name="AAPL" data={linearData} />
        </StockChart>
    );
}
