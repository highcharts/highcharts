import type { Highcharts } from '@highcharts/react';

export type HighchartsWithTemplating = typeof Highcharts & {
    Templating: { helpers: Record<string, (...args: unknown[]) => unknown> };
};
