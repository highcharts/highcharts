import type { BoxPlotSeriesProps } from '@highcharts/react/series/BoxPlot';
import type { PolygonSeriesProps } from '@highcharts/react/series/Polygon';

export type PolygonData = NonNullable<PolygonSeriesProps['data']>;

export type BoxPlotData = NonNullable<BoxPlotSeriesProps['data']>;

export type ViolinSeriesData = {
    categories: string[];
    polygonSeries: { name: string; data: PolygonData; stat: number[] }[];
    boxplotData: BoxPlotData;
};
