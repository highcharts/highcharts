import type { Highcharts } from '@highcharts/react';

export type ArrowPoint = Highcharts.Point & {
    dlBox?: Highcharts.SVGAttributes;
    shapeType?: string;
    stackY?: number;
};
