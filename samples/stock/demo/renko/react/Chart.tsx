import { StockChart } from '@highcharts/react/Stock';
import { Title } from '@highcharts/react';
import { RenkoSeries } from '@highcharts/react/series/Renko';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { useChartData } from './hooks/useChartData';

export default function RenkoChart() {
    const linearData = useChartData();

    if (!linearData) return null;

    return (
        <StockChart>
            <Title>AAPL Stock Price on Renko chart</Title>
            <Exporting />
            <RenkoSeries name="AAPL" data={linearData} />
        </StockChart>
    );
}
