import type {
    DependencyWheelSeriesProps
} from '@highcharts/react/series/DependencyWheel';

export const electricityFlows: NonNullable<DependencyWheelSeriesProps['data']> =
    [
        {
            from: 'Germany',
            to: 'Denmark',
            weight: 512,
            weightTo: 5399
        },
        {
            from: 'Germany',
            to: 'Netherlands',
            weight: 3066,
            weightTo: 3772
        },
        {
            from: 'Germany',
            to: 'Norway',
            weight: 1102,
            weightTo: 5954
        },
        {
            from: 'Germany',
            to: 'Sweden',
            weight: 109,
            weightTo: 881
        },
        {
            from: 'Denmark',
            to: 'Netherlands',
            weight: 912,
            weightTo: 1318
        },
        {
            from: 'Denmark',
            to: 'Norway',
            weight: 1397,
            weightTo: 1381
        },
        {
            from: 'Denmark',
            to: 'Sweden',
            weight: 731,
            weightTo: 3377
        },
        {
            from: 'Denmark',
            to: 'UK',
            weight: 1882,
            weightTo: 1049
        },
        {
            from: 'Netherlands',
            to: 'Norway',
            weight: 583,
            weightTo: 487
        },
        {
            from: 'Netherlands',
            to: 'UK',
            weight: 1666,
            weightTo: 261
        },
        {
            from: 'Norway',
            to: 'Sweden',
            weight: 1296,
            weightTo: 3211
        },
        {
            from: 'Norway',
            to: 'UK',
            weight: 1766,
            weightTo: 1201
        }
    ];
