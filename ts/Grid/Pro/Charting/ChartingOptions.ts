/* *
 *
 *  Grid Charting options
 *
 *  (c) 2020-2026 Highsoft AS
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *
 *  Authors:
 *  - Markus Barstad
 *
 * */

'use strict';


/* *
 *
 *  Imports
 *
 * */

import type Grid from '../../Core/Grid';
import type Charting from './Charting';
import type { AnyRecord } from '../../../Shared/Types';
import type { GridEvent } from '../../Core/GridUtils';
import type { RowId } from '../../Core/Data/DataProvider';


/* *
 *
 *  Declarations
 *
 * */

/**
 * Chart types the Grid can create from its data. `stackedColumn` is a column
 * chart with the series stacked on top of each other.
 */
export type ChartingChartType = (
    'area' | 'bar' | 'bubble' | 'column' | 'line' | 'pie' | 'scatter' |
    'stackedColumn'
);

/**
 * Options for creating charts from the Grid data.
 */
export interface ChartingOptions {
    /**
     * Highcharts options merged into every chart created from the Grid, after
     * the generated options.
     */
    chartOptions?: AnyRecord;

    /**
     * Enable charts in cell and header menus. Requires Highcharts. A cell
     * range takes precedence over selected rows. With neither, the chart
     * includes all rows. Numeric columns pair with the first non-numeric
     * data column.
     *
     * Custom cell menus can include `createChart` in `cells.contextMenu.items`.
     *
     * @default false
     */
    enabled?: boolean;

    /**
     * Whether charts follow the Grid data. A live chart updates when rows are
     * sorted, filtered, edited or changed in the data table, and keeps
     * charting the same columns and rows. Options set on the chart, such as
     * in the `beforeChartCreate` event, are kept.
     *
     * @default true
     */
    live?: boolean;

    /**
     * The chart types to offer, in order of preference. Types that do not fit
     * the selected data are left out.
     *
     * @default ['line', 'area', 'column', 'stackedColumn', 'bar', 'pie', 'scatter', 'bubble']
     */
    types?: Array<ChartingChartType>;
}

/**
 * Options for `grid.charting.createChart()`.
 */
export interface CreateChartOptions {
    /**
     * Highcharts options merged into the generated options, after the
     * `charting.chartOptions` of the Grid.
     */
    chartOptions?: AnyRecord;

    /**
     * The ids of the columns to chart. Defaults to every enabled column bound
     * to data.
     */
    columns?: Array<string>;

    /**
     * Whether the chart follows the Grid data. Defaults to `charting.live`.
     */
    live?: boolean;

    /**
     * The element, or its id, to render the chart in. When not set, the chart
     * opens in a popup over the Grid.
     */
    renderTo?: string | HTMLElement;

    /**
     * Rows to chart in Grid order after filtering. Defaults to all rows.
     * An array of row IDs fixes the set. With `'selected'`, live charts follow
     * row selection and include all rows when the selection is empty.
     */
    rows?: Array<RowId> | 'selected';

    /**
     * The chart type. Defaults to the first recommended type for the columns.
     */
    type?: ChartingChartType;
}

/**
 * Payload of the `beforeChartCreate` event.
 */
export interface BeforeChartCreateEvent extends GridEvent<Grid> {
    /**
     * The generated chart options. Change them in place to customize the
     * chart.
     */
    chartOptions: AnyRecord;

    /**
     * The ids of the charted columns.
     */
    columns: Array<string>;

    /**
     * The chart type.
     */
    chartType: ChartingChartType;

    /**
     * Cancels the chart creation.
     */
    preventDefault: () => void;
}

/**
 * Payload of the `afterChartCreate` event.
 */
export interface AfterChartCreateEvent extends GridEvent<Grid> {
    /**
     * The created Highcharts chart.
     */
    chart: AnyRecord;

    /**
     * The ids of the charted columns.
     */
    columns: Array<string>;

    /**
     * The chart type.
     */
    chartType: ChartingChartType;
}


/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Options' {
    interface Options {
        /**
         * Options for creating Highcharts charts from the Grid data. Requires
         * Highcharts to be loaded.
         */
        charting?: ChartingOptions;
    }
}

declare module '../../Core/Options' {
    interface LangOptions {
        /**
         * Language options for creating charts from the Grid data.
         */
        charting?: {
            /**
             * The header menu label for charting a column.
             *
             * @default 'Chart this column'
             */
            chartColumn?: string;

            /**
             * Replaces `chartColumn` or `createChart` inside the selection.
             *
             * @default 'Chart selection'
             */
            chartSelection?: string;

            /**
             * The labels of the chart types in the context menus.
             */
            chartTypes?: Partial<Record<ChartingChartType, string>>;

            /**
             * The accessible label of the button closing the chart popup.
             *
             * @default 'Close chart'
             */
            closeChart?: string;

            /**
             * The cell menu label for choosing a chart type.
             *
             * @default 'Create chart'
             */
            createChart?: string;
        };
    }
}

declare module '../GridEvents' {
    interface GridEvents {
        /**
         * Fires before chart creation. Edit `event.chartOptions` to customize
         * the chart or call `event.preventDefault()` to cancel.
         */
        beforeChartCreate?: (this: Grid, e: BeforeChartCreateEvent) => void;

        /**
         * Fires after chart creation.
         */
        afterChartCreate?: (this: Grid, e: AfterChartCreateEvent) => void;
    }
}

declare module '../../Core/ContextMenu/ContextMenuOptions' {
    interface MenuItemIdRegistry {
        createChart: never;
    }
}

declare module '../../Core/Grid' {
    export default interface Grid {
        charting?: Charting;
    }
}
