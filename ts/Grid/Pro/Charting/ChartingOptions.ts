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
     * Whether to offer charts in the context menus. Right-clicking a cell
     * charts its column against the first non-numeric column, and
     * right-clicking a column header charts that column. When the cell or
     * column is part of the selected cells, the selection is charted instead.
     * A selected cell range charts its own rows. Otherwise the charts follow
     * the selected rows if any, or show all rows. Requires Highcharts to be
     * loaded.
     *
     * The `createChart` menu item can also be placed in
     * `cells.contextMenu.items` like any other registered item.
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
     * The rows to chart. The rows are charted in the order the Grid presents
     * them, and rows filtered out are left out. Defaults to every row after
     * sorting and filtering.
     *
     * Set to `'selected'` to chart the rows selected with row selection, or
     * every row when none is selected. A live chart then follows the row
     * selection. An array of row ids charts those rows only, whatever the
     * user selects.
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
             * The label of the column header menu item that charts the
             * column.
             *
             * @default 'Chart this column'
             */
            chartColumn?: string;

            /**
             * The label of the context menu item that charts the selected
             * cells, shown instead of `chartColumn` or `createChart` when the
             * menu is opened inside the selection.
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
             * The label of the cell context menu item that opens the chart
             * types.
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
         * Callback function to be called before a chart is created from the
         * Grid data. Change `event.chartOptions` to customize the chart, or
         * call `event.preventDefault()` to cancel it.
         */
        beforeChartCreate?: (this: Grid, e: BeforeChartCreateEvent) => void;

        /**
         * Callback function to be called after a chart was created from the
         * Grid data.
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
