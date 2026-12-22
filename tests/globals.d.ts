/* eslint-disable @typescript-eslint/no-explicit-any */
import type { default as Chart } from '~code/esm/highcharts.src.js';

import type ChartType from '~ts/Core/Chart/Chart.ts';
import type GridType from '~ts/Grid/Core/Grid.ts';
import type DashboardsType from '~ts/Dashboards/Board.ts';

type HighchartsType = typeof Chart & {
    chart: typeof ChartType.chart;
    charts: (ChartType | undefined)[];
};

declare global {
    const Highcharts: HighchartsType;
    const Grid: typeof GridType;
    const Dashboards: typeof DashboardsType;

    interface Window {
        Highcharts: HighchartsType;
        Grid: typeof GridType;
        HCVisualSetup?: {
            initialized?: boolean;
            mode?: string;
            beforeSample?(): void;
            afterSample?(): void;
            hasPendingRequests?(): boolean;
            hasPendingRenders?(chart: { series: object[] }): boolean;
            markOptionsClean?(): void;
            configure?(options: { mode?: string }): string;
            deepClone?<T>(obj: T, seen?: WeakMap<any, any>): T;
        };
        setHCStyles?(chart: any): void;
    }
}
