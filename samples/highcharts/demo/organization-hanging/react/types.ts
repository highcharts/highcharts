import type {
    OrganizationSeriesProps
} from '@highcharts/react/series/Organization';

export type OrganizationNodes = NonNullable<
    NonNullable<OrganizationSeriesProps['options']>['nodes']
>;
