import type { Highcharts } from '@highcharts/react';

export type IconSeries = Highcharts.Series & {
    icon?: Highcharts.SVGElement;
};
