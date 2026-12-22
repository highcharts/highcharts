import type { LineSeriesProps } from '@highcharts/react/series/Line';

export type EtfData = {
    CSPX: NonNullable<LineSeriesProps['data']>;
    Other: NonNullable<LineSeriesProps['data']>;
};
