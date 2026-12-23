import type { Highcharts } from '@highcharts/react';

export type NordicTopology = Highcharts.TopoJSON & {
    objects: {
        default: {
            geometries: Array<{
                properties: {
                    'hc-key': string;
                };
            }>;
        };
    };
};

export type ChartData = {
    nordicTopology: NordicTopology;
    topologies: Record<string, Highcharts.TopoJSON>;
};
