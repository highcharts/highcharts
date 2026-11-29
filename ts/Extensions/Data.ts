/* *
 *
 *  Data module
 *
 *  (c) 2012-2026 Highsoft AS
 *  Author: Torstein Hønsi
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *
 * */

'use strict';

/* *
 *
 *  Imports
 *
 * */

import type XAxisOptions from '../Core/Axis/AxisOptions';
import type { DateFormatObject } from '../Data/Converters/DataConverter';
import type JSON from '../Core/JSON';
import type Options from '../Core/Options';
import type SeriesOptions from '../Core/Series/SeriesOptions';

import Axis from '../Core/Axis/Axis.js';
import Chart from '../Core/Chart/Chart.js';
import { getOptions } from '../Core/Defaults.js';
import DataTableCore from '../Data/DataTableCore.js';
import G from '../Core/Globals.js';
const { doc } = G;
import { ajax } from '../Core/HttpUtilities.js';
import Point from '../Core/Series/Point.js';
import SeriesRegistry from '../Core/Series/SeriesRegistry.js';
const { seriesTypes } = SeriesRegistry;
import Time from '../Core/Time.js';
import {
    addEvent,
    defined,
    extend,
    fireEvent,
    internalClearTimeout,
    isNumber,
    merge,
    objectEach,
    splat
} from '../Shared/Utilities.js';
import { error } from '../Core/Utilities.js';

/* *
 *
 * Declarations
 *
 * */

declare module '../Core/Chart/ChartBase' {
    interface ChartBase {
        /**
         * The data parser for this chart.
         *
         * @requires modules/data
         */
        data?: Data;

        /** @internal */
        hasDataDef?: boolean;

        /** @internal */
        liveDataURL?: string;
    }
}
declare module '../Core/Options' {
    interface Options {

        /**
         * The Data module provides a simplified interface for adding data to
         * a chart from sources like CVS, HTML tables or grid views. See also
         * the [tutorial article on the Data module](
         * https://www.highcharts.com/docs/working-with-data/data-module).
         *
         * It requires the `modules/data.js` file to be loaded.
         *
         * Please note that the default way of adding data in Highcharts,
         * without the need of a module, is through the
         * [series._type_.data](#series.line.data) option.
         *
         * @sample {highcharts} highcharts/demo/column-parsed/
         *         HTML table
         * @sample {highcharts} highcharts/data/csv/
         *         CSV
         *
         * @since    4.0
         * @requires modules/data
         */
        data?: DataOptions;
    }
}

/**
 * Possible types for a data item in a column or row.
 */
type DataValueType = (number|string|null);

/** @internal */
interface DataAfterCompleteCallbackFunction {
    (dataInstance: Data, chartOptions?: Partial<Options>): void;
}

/**
 * Callback function to modify the CSV before parsing it by the data module.
 *
 * @callback Highcharts.DataBeforeParseCallbackFunction
 *
 * @param {string} csv
 *        The CSV to modify.
 *
 * @param {Highcharts.Data} ctx
 *        The Data instance.
 *
 * @return {string}
 *         The CSV to parse.
 */
interface DataBeforeParseCallbackFunction {
    (csv: string, ctx: Data): string;
}

interface DataColumnsArray extends Array<DataValueType> {
    isDatetime?: boolean;
    isNumeric?: boolean;
    mixed?: boolean;
    name?: string;
}

/**
 * Callback function that gets called after parsing data.
 *
 * @param {Highcharts.Options} chartOptions
 *        The chart options that were used.
 */
interface DataCompleteCallbackFunction {
    (chartOptions: Partial<Options>): void;
}

interface DataOptions {
    /**
     * The afterComplete hook is used internally to avoid conflict with the
     * externally available complete option.
     * @internal
     */
    afterComplete?: DataAfterCompleteCallbackFunction;

    /**
     * A callback function to modify the CSV before parsing it. Returns the
     * modified string.
     *
     * @sample {highcharts} highcharts/demo/line-csv/
     *         Modify CSV before parse
     *
     * @since 6.1
     */
    beforeParse?: DataBeforeParseCallbackFunction;

    /**
     * A two-dimensional array representing the input data on tabular form.
     * This input can be used when the data is already parsed, for example
     * from a grid view component. Each cell can be a string or number.
     * If not switchRowsAndColumns is set, the columns are interpreted as
     * series.
     *
     * @see [data.rows](#data.rows)
     *
     * @sample {highcharts} highcharts/data/columns/
     *         Columns
     *
     * @since 4.0
     */
    columns?: Array<DataColumnsArray>;

    /**
     * A URL to a remote JSON dataset, structured as a column array.
     * Will be fetched when the chart is created using Ajax.
     *
     * @sample highcharts/demo/livedata-columns
     *         Columns with live polling
     */
    columnsURL?: string;

    /**
     * An array option that specifies the data type for each column in the
     * series loaded within the data module.
     *
     * Possible values: `"string"`, `"number"`, `"float"`, `"date"`.
     *
     * @sample {highcharts|highstock} highcharts/data/column-types/
     *         X-axis categories based on CSV data
     * @sample {highmaps} highcharts/data/column-types-map/
     *         Map chart created with fips from CSV
     *
     * @since 11.3.0
     */
    columnTypes?: Array<'string'|'number'|'float'|'date'>;

    /**
     * The callback that is evaluated when the data is finished loading,
     * optionally from an external source, and parsed. The first argument
     * passed is a finished chart options object, containing the series.
     * These options can be extended with additional options and passed
     * directly to the chart constructor.
     *
     * @see [data.parsed](#data.parsed)
     *
     * @sample {highcharts} highcharts/data/complete/
     *         Modify data on complete
     *
     * @since 4.0
     */
    complete?: DataCompleteCallbackFunction;

    /**
     * A comma delimited string to be parsed. Related options are [startRow](
     * #data.startRow), [endRow](#data.endRow), [startColumn](#data.startColumn)
     * and [endColumn](#data.endColumn) to delimit what part of the table
     * is used. The [lineDelimiter](#data.lineDelimiter) and [itemDelimiter](
     * #data.itemDelimiter) options define the CSV delimiter formats.
     *
     * The built-in CSV parser doesn't support all flavours of CSV, so in
     * some cases it may be necessary to use an external CSV parser. See
     * [this example](https://jsfiddle.net/highcharts/u59176h4/) of parsing
     * CSV through the MIT licensed [Papa Parse](http://papaparse.com/)
     * library.
     *
     * @sample {highcharts} highcharts/data/csv/
     *         Data from CSV
     *
     * @since 4.0
     */
    csv?: string;

    /**
     * An URL to a remote CSV dataset. Will be fetched when the chart is created
     * using Ajax.
     *
     * @sample highcharts/demo/livedata-columns
     *         Categorized bar chart with CSV and live polling
     * @sample highcharts/data/livedata-csv
     *         Time based line chart with CSV and live polling
     */
    csvURL?: string;

    /**
     * Sets the refresh rate for data polling when importing remote dataset by
     * setting [data.csvURL](data.csvURL), [data.rowsURL](data.rowsURL),
     * [data.columnsURL](data.columnsURL), or
     * [data.googleSpreadsheetKey](data.googleSpreadsheetKey).
     *
     * Note that polling must be enabled by setting
     * [data.enablePolling](data.enablePolling) to true.
     *
     * The value is the number of seconds between pollings.
     * It cannot be set to less than 1 second.
     *
     * @sample highcharts/demo/live-data
     *         Live data with user set refresh rate
     *
     * @default 1
     */
    dataRefreshRate?: number;

    /**
     * Which of the predefined date formats in Date.prototype.dateFormats
     * to use to parse date values. Defaults to a best guess based on what
     * format gives valid and ordered dates.
     *
     * Valid options include: `YYYY/mm/dd`, `dd/mm/YYYY`, `mm/dd/YYYY`,
     * `dd/mm/YY`, `mm/dd/YY`.
     *
     * @see [data.parseDate](#data.parseDate)
     *
     * @sample {highcharts} highcharts/data/dateformat-auto/
     *         Best guess date format
     *
     * @since 4.0
     */
    dateFormat?: string;

    /**
     * The decimal point used for parsing numbers in the CSV.
     *
     * If both this and data.delimiter is set to `undefined`, the parser will
     * attempt to deduce the decimal point automatically.
     *
     * @sample {highcharts} highcharts/data/delimiters/
     *         Comma as decimal point
     *
     * @default '.'
     * @since   4.1.0
     */
    decimalPoint?: string;

    /**
     * Enables automatic refetching of remote datasets every _n_ seconds
     * (defined by setting [data.dataRefreshRate](data.dataRefreshRate)).
     *
     * Only works when either [data.csvURL](data.csvURL),
     * [data.rowsURL](data.rowsURL), [data.columnsURL](data.columnsURL), or
     * [data.googleSpreadsheetKey](data.googleSpreadsheetKey).
     *
     * @sample highcharts/demo/live-data
     *         Live data
     * @sample highcharts/demo/livedata-columns
     *         Categorized bar chart with CSV and live polling
     *
     * @default false
     */
    enablePolling?: boolean;

    /**
     * In tabular input data, the last column (indexed by 0) to use. Defaults
     * to the last column containing data.
     *
     * @sample {highcharts} highcharts/data/start-end/
     *         Limited data
     *
     * @since 4.0
     */
    endColumn?: number;

    /**
     * In tabular input data, the last row (indexed by 0) to use. Defaults
     * to the last row containing data.
     *
     * @sample {highcharts} highcharts/data/start-end/
     *         Limited data
     *
     * @since 4.0.4
     */
    endRow?: number;

    /**
     * Whether to use the first row in the data set as series names.
     *
     * @sample {highcharts} highcharts/data/start-end/
     *         Don't get series names from the CSV
     * @sample {highstock} highcharts/data/start-end/
     *         Don't get series names from the CSV
     *
     * @default true
     * @since   4.1.0
     * @product highcharts highstock gantt
     */
    firstRowAsNames?: boolean;

    /**
     * The Google Spreadsheet API key required for access generated at
     * [API Services / Credentials](https://console.cloud.google.com/apis/credentials).
     * See a comprehensive tutorial for setting up the key at the
     * [Hands-On Data Visualization](https://handsondataviz.org/google-sheets-api-key.html)
     * book website.
     *
     * @sample {highcharts} highcharts/data/google-spreadsheet/
     *         Load a Google Spreadsheet
     *
     * @since 9.2.2
     */
    googleAPIKey?: string;

    /**
     * The key or `spreadsheetId` value for a Google Spreadsheet to load. See
     * [developers.google.com](https://developers.google.com/sheets/api/guides/concepts)
     * for how to find the `spreadsheetId`.
     *
     * In order for Google Sheets to load, a valid [googleAPIKey](
     * #data.googleAPIKey) must also be given.
     *
     * @sample {highcharts} highcharts/data/google-spreadsheet/
     *         Load a Google Spreadsheet
     *
     * @since 4.0
     */
    googleSpreadsheetKey?: string;

    /**
     * The Google Spreadsheet `range` to use in combination with
     * [googleSpreadsheetKey](#data.googleSpreadsheetKey). See
     * [developers.google.com](https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/get)
     * for details.
     *
     * If given, it takes precedence over `startColumn`, `endColumn`, `startRow`
     * and `endRow`.
     *
     * ```js
     * googleSpreadsheetRange: 'Fruit Consumption' // Load a named worksheet
     * googleSpreadsheetRange: 'A:Z' // Load columns A to Z
     * ```
     *
     * @sample {highcharts} highcharts/data/google-spreadsheet/
     *         Load a Google Spreadsheet
     *
     * @since 9.2.2
     */
    googleSpreadsheetRange?: string;

    /**
     * Item or cell delimiter for parsing CSV. Defaults to the tab character
     * `\t` if a tab character is found in the CSV string, if not it defaults
     * to `,`.
     *
     * If this is set to false or undefined, the parser will attempt to deduce
     * the delimiter automatically.
     *
     * @sample {highcharts} highcharts/data/delimiters/
     *         Delimiters
     *
     * @since 4.0
     */
    itemDelimiter?: string;

    /**
     * Line delimiter for parsing CSV.
     *
     * @sample {highcharts} highcharts/data/delimiters/
     *         Delimiters
     *
     * @default '\n'
     * @since   4.0
     */
    lineDelimiter?: string;

    /**
     * A callback function to access the parsed columns, the two-dimensional
     * input data array directly, before they are interpreted into series
     * data and categories. Return `false` to stop completion, or call
     * `this.complete()` to continue async.
     *
     * @see [data.complete](#data.complete)
     *
     * @sample {highcharts} highcharts/data/parsed/
     *         Modify data after parse
     *
     * @since 4.0
     */
    parsed?: DataParsedCallbackFunction;

    /**
     * A callback function to parse string representations of dates into
     * JavaScript timestamps. Should return an integer timestamp on success.
     *
     * @see [dateFormat](#data.dateFormat)
     *
     * @since 4.0
     */
    parseDate?: DataParseDateCallbackFunction|false;

    /**
     * The same as the columns input option, but defining rows instead of
     * columns.
     *
     * @see [data.columns](#data.columns)
     *
     * @sample {highcharts} highcharts/data/rows/
     *         Data in rows
     *
     * @since 4.0
     */
    rows?: Array<DataColumnsArray>;

    /**
     * A URL to a remote JSON dataset, structured as a row array.
     * Will be fetched when the chart is created using Ajax.
     *
     * @sample highcharts/data/livedata-rows
     *         Rows with live polling
     */
    rowsURL?: string;

    /**
     * An array containing dictionaries for each series. A dictionary exists of
     * Point property names as the key and the CSV column index as the value.
     *
     * @sample {highcharts} highcharts/data/seriesmapping-label/
     *         Label from data set
     *
     * @since 4.0.4
     */
    seriesMapping?: Array<Record<string, number>>;

    /**
     * In tabular input data, the first column (indexed by 0) to use.
     *
     * @sample {highcharts} highcharts/data/start-end/
     *         Limited data
     *
     * @default 0
     * @since   4.0
     */
    startColumn?: number;

    /**
     * In tabular input data, the first row (indexed by 0) to use.
     *
     * @sample {highcharts} highcharts/data/start-end/
     *         Limited data
     *
     * @default 0
     * @since   4.0
     */
    startRow?: number;

    /**
     * Switch rows and columns of the input data, so that `this.columns`
     * effectively becomes the rows of the data set, and the rows are
     * interpreted as series.
     *
     * @sample {highcharts} highcharts/data/switchrowsandcolumns/
     *         Switch rows and columns
     *
     * @default false
     * @since   4.0
     */
    switchRowsAndColumns?: boolean;

    /**
     * An HTML table or the id of such to be parsed as input data. Related
     * options are `startRow`, `endRow`, `startColumn` and `endColumn` to
     * delimit what part of the table is used.
     *
     * @sample {highcharts} highcharts/demo/column-parsed/
     *         Parsed table
     *
     * @since 4.0
     */
    table?: (string|HTMLTableElement);
}

/**
 * Callback function to parse string representations of dates into
 * JavaScript timestamps (milliseconds since 1.1.1970).
 *
 * @param {string} dateValue
 *
 * @return {number}
 *         Timestamp (milliseconds since 1.1.1970) as integer for Date class.
 */
interface DataParseDateCallbackFunction {
    (dateValue: string): number;
}

/**
 * Callback function to access the parsed columns, the two-dimensional
 * input data array directly, before they are interpreted into series
 * data and categories.
 *
 * @param {Array<Array<Highcharts.DataValueType>>} columns
 *        The parsed columns by the data module.
 * @param {Highcharts.Data} ctx
 *        The Data object instance.
 *
 * @return {boolean|undefined}
 *         Return `false` to stop completion, or call `this.complete()` to
 *         continue async.
 */
interface DataParsedCallbackFunction {
    (columns: Array<DataColumnsArray>, ctx: Data): (boolean|undefined);
}

/** @internal */
interface DataValueCountObject {
    global: number;
    globalPointArrayMap: Array<string>;
    individual: Array<number>;
    seriesBuilders: Array<SeriesBuilder>;
    xColumns: Array<number>;
}

/** @internal */
interface SeriesBuilderReaderObject {
    columnIndex: (number|undefined);
    configName: string;
}

/* *
 *
 *  Functions
 *
 * */

/**
 * Get the free column indexes.
 *
 * @param {number} numberOfColumns
 * The number of columns.
 *
 * @param {Array<SeriesBuilder>} seriesBuilders
 * The seriesBuilders.
 *
 * @return {Array<number>}
 * The free indexes.
 *
 * @internal
 */
function getFreeIndexes(
    numberOfColumns: number,
    seriesBuilders: Array<SeriesBuilder>
): Array<number> {
    // Add all columns as free
    const freeIndexes: Array<boolean> = new Array(numberOfColumns).fill(true),
        freeIndexValues: Array<number> = [];

    // Loop all defined builders and remove their referenced columns
    seriesBuilders.forEach((seriesBuilder): void => {
        seriesBuilder.getReferencedColumnIndexes().forEach((index): void => {
            freeIndexes[index] = false;
        });
    });

    // Collect the values for the free indexes
    freeIndexes.forEach((isFree, i): void => {
        if (isFree) {
            freeIndexValues.push(i);
        }
    });

    return freeIndexValues;
}

/**
 * Checks if the data options has URL options.
 *
 * @internal
 *
 * @param {Highcharts.DataOptions} options
 * The data options to check.
 *
 * @return {boolean}
 * Returns true if any of the URL options is set.
 */
function hasURLOption(options: DataOptions): boolean {
    return !!(options.rowsURL || options.csvURL || options.columnsURL);
}

/**
 * Gets the polling interval in milliseconds from the `dataRefreshRate`
 * option. Missing, invalid or nonfinite rates fall back to two seconds, and
 * rates above the largest timer delay browsers support are capped to it, as
 * longer delays fire immediately (#25572).
 *
 * @internal
 *
 * @param {Highcharts.DataOptions} options
 * The data options to read the refresh rate from.
 *
 * @param {number} minimum
 * The minimum polling interval in milliseconds.
 *
 * @return {number}
 * The polling interval in milliseconds.
 */
function getRefreshInterval(options: DataOptions, minimum: number): number {
    const refreshRate = Number(options.dataRefreshRate);

    return Math.min(
        Math.max(
            (isNumber(refreshRate) && refreshRate || 2) * 1000,
            minimum
        ),
        // Largest delay a timer can hold, 2^31 - 1 ms (~24.8 days)
        2147483647
    );
}

/* *
 *
 *  Class
 *
 * */

/**
 * The Data class
 *
 * @requires modules/data
 *
 * @class
 * @name Highcharts.Data
 *
 * @param {Highcharts.DataOptions} dataOptions
 *
 * @param {Highcharts.Options} [chartOptions]
 *
 * @param {Highcharts.Chart} [chart]
 */
class Data {

    /* *
     *
     *  Static Properties
     *
     * */

    /**
     * Creates a data object to parse data for a chart.
     *
     * @function Highcharts.data
     */
    public static data(
        dataOptions: DataOptions,
        chartOptions: Partial<Options> = {},
        chart: Chart
    ): Data {
        return new Data(dataOptions, chartOptions, chart);
    }

    /**
     * Reorganize rows into columns.
     *
     * @function Highcharts.Data.rowsToColumns
     */
    public static rowsToColumns(
        rows: (Array<DataColumnsArray>|undefined)
    ): (Array<DataColumnsArray>|undefined) {
        let row,
            rowsLength,
            col,
            colsLength,
            columns: (Array<DataColumnsArray>|undefined);

        if (rows) {
            columns = [];
            rowsLength = rows.length;
            for (row = 0; row < rowsLength; row++) {
                colsLength = rows[row].length;
                for (col = 0; col < colsLength; col++) {
                    if (!columns[col]) {
                        columns[col] = [];
                    }
                    columns[col][row] = rows[row][col];
                }
            }
        }

        return columns;
    }

    /* *
     *
     *  Constructors
     *
     * */

    public constructor(
        dataOptions: DataOptions,
        chartOptions: Partial<Options> = {},
        chart: Chart
    ) {
        this.chart = chart;
        this.chartOptions = chartOptions;
        this.options = dataOptions;
        this.rawColumns = [];
        this.init(dataOptions, chartOptions, chart);
    }

    /* *
     *
     *  Properties
     *
     * */

    /** @internal */
    public alternativeFormat?: string;

    /**
     * The chart instance.
     * @internal
     */
    public chart: Chart;

    /**
     * A copy of the chart options.
     * @internal
     */
    public chartOptions: Partial<Options>;

    /**
     * The final parsed columns.
     */
    public columns?: Array<DataColumnsArray>;

    /**
     * The detected date format for the data columns.
     * @internal
     */
    public dateFormat?: string;

    /**
     * The decimal point used for parsing numbers in the CSV.
     * @internal
     */
    public decimalRegex?: RegExp;

    /**
     * Whether to use the first row as names.
     * @internal
     */
    public firstRowAsNames?: boolean;

    /**
     * Whether the chart owning this data parser has been destroyed. Pending
     * live data requests are ignored when it has.
     * @internal
     */
    public destroyed?: boolean;

    /**
     * The timeout id for fetching live data.
     * @internal
     */
    public liveDataTimeout?: number;

    /**
     * Raw columns from the data source.
     * @internal
     */
    public rawColumns: Array<Array<string>>;

    /**
     * A collection of two-dimensional arrays.
     * @internal
     */
    public rowsToColumns = Data.rowsToColumns; // Backwards compatibility

    /**
     * The Data class' options.
     * @internal
     */
    public options: DataOptions;

    /**
     * An object containing columns by point value.
     * @internal
     */
    public valueCount?: DataValueCountObject;

    /**
     * The x-axis options.
     * @internal
     */
    public xAxisOptions?: {
        type?: XAxisOptions['type'];
        uniqueNames?: false;
    };

    /* *
     *
     *  Functions
     *
     * */

    /**
     * Initialize the Data object with the given options
     *
     * @internal
     * @function Highcharts.Data#init
     */
    public init(
        dataOptions: DataOptions,
        chartOptions?: Partial<Options>,
        chart?: Chart
    ): void {

        let decimalPoint = dataOptions.decimalPoint,
            hasData;

        if (chartOptions) {
            this.chartOptions = chartOptions;
        }
        if (chart) {
            this.chart = chart;
        }

        if (decimalPoint !== '.' && decimalPoint !== ',') {
            decimalPoint = void 0;
        }

        this.options = dataOptions;
        this.columns = (
            dataOptions.columns ||
            this.rowsToColumns(dataOptions.rows) ||
            []
        );

        this.firstRowAsNames = dataOptions.firstRowAsNames ??
            this.firstRowAsNames ?? true;

        this.decimalRegex = (
            decimalPoint &&
            new RegExp('^(-?[0-9]+)' + decimalPoint + '([0-9]+)$')
        );

        // Always stop old polling when we have new options
        this.stopPolling();

        // This is a two-dimensional array holding the raw, trimmed string
        // values with the same organization as the columns array. It makes it
        // possible for example to revert from interpreted timestamps to
        // string-based categories.
        this.rawColumns = [];

        // No need to parse or interpret anything
        if (this.columns.length) {
            this.dataFound();
            hasData = !hasURLOption(dataOptions);
        }

        if (!hasData) {
            // Fetch live data
            hasData = this.fetchLiveData();
        }

        if (!hasData) {
            // Parse a CSV string if options.csv is given. The parseCSV function
            // returns a columns array, if it has no length, we have no data
            hasData = Boolean(this.parseCSV().length);
        }

        if (!hasData) {
            // Parse a HTML table if options.table is given
            hasData = Boolean(this.parseTable().length);
        }

        if (!hasData) {
            // Parse a Google Spreadsheet
            hasData = this.parseGoogleSpreadsheet();
        }

        if (!hasData && dataOptions.afterComplete) {
            dataOptions.afterComplete(this);
        }
    }

    /**
     * Get the column distribution. For example, a line series takes a single
     * column for Y values. A range series takes two columns for low and high
     * values respectively, and an OHLC series takes four columns.
     *
     * @function Highcharts.Data#getColumnDistribution
     * @internal
     */
    public getColumnDistribution(): asserts this is this & {
        valueCount: DataValueCountObject
    } {
        const chartOptions = this.chartOptions,
            options = this.options,
            xColumns: Array<number> = [],
            getValueCount = function (type: string = 'line'): number {
                return (
                    seriesTypes[type].prototype.pointArrayMap || [0]
                ).length;
            },
            getPointArrayMap = function (
                type: string = 'line'
            ): (Array<string>|undefined) {
                return seriesTypes[type].prototype.pointArrayMap;
            },
            globalType = chartOptions?.chart?.type,
            individualCounts: Array<number> = [],
            seriesBuilders: Array<SeriesBuilder> = [],

            // If no series mapping is defined, check if the series array is
            // defined with types.
            seriesMapping = (
                options?.seriesMapping ||
                chartOptions?.series?.map(function (): Record<string, number> {
                    return { x: 0 };
                }) ||
                []
            );

        let seriesIndex = 0;

        (chartOptions?.series || []).forEach(
            (series): void => {
                individualCounts.push(getValueCount(series.type || globalType));
            }
        );

        // Collect the x-column indexes from seriesMapping
        seriesMapping.forEach((mapping): void => {
            xColumns.push(mapping.x || 0);
        });

        // If there are no defined series with x-columns, use the first column
        // as x column
        if (xColumns.length === 0) {
            xColumns.push(0);
        }

        // Loop all seriesMappings and constructs SeriesBuilders from
        // the mapping options.
        seriesMapping.forEach((mapping): void => {
            const builder = new SeriesBuilder(),
                numberOfValueColumnsNeeded = individualCounts[seriesIndex] ||
                    getValueCount(globalType),
                seriesArr = chartOptions?.series ?? [],
                series = seriesArr[seriesIndex] ?? {},
                defaultPointArrayMap = getPointArrayMap(
                    series.type || globalType
                ),
                pointArrayMap = defaultPointArrayMap ?? ['y'];

            if (
                // User-defined x.mapping
                defined(mapping.x) ||
                // All non cartesian don't need 'x'
                (series as any).isCartesian ||
                // Except pie series:
                !defaultPointArrayMap
            ) {
                // Add an x reader from the x property or from an undefined
                // column if the property is not set. It will then be auto
                // populated later.
                builder.addColumnReader(mapping.x, 'x');
            }

            // Add all column mappings
            objectEach(mapping, function (val: number, name: string): void {
                if (name !== 'x') {
                    builder.addColumnReader(val, name);
                }
            });

            // Add missing columns
            for (let i = 0; i < numberOfValueColumnsNeeded; i++) {
                if (!builder.hasReader(pointArrayMap[i])) {
                    // Create and add a column reader for the next free column
                    // index
                    builder.addColumnReader(void 0, pointArrayMap[i]);
                }
            }

            seriesBuilders.push(builder);
            seriesIndex++;
        });

        let globalPointArrayMap = getPointArrayMap(globalType);

        if (typeof globalPointArrayMap === 'undefined') {
            globalPointArrayMap = ['y'];
        }

        this.valueCount = {
            global: getValueCount(globalType),
            xColumns: xColumns,
            individual: individualCounts,
            seriesBuilders: seriesBuilders,
            globalPointArrayMap: globalPointArrayMap
        };
    }

    /**
     * When the data is parsed into columns, either by CSV, table, GS or direct
     * input, continue with other operations.
     *
     * @internal
     * @function Highcharts.Data#dataFound
     */
    public dataFound(): void {
        if (this.options.switchRowsAndColumns) {
            this.columns = this.rowsToColumns(this.columns);
        }

        // Interpret the info about series and columns
        this.getColumnDistribution();

        // Interpret the values into right types
        this.parseTypes();

        // Handle columns if a handleColumns callback is given
        if (this.parsed() !== false) {

            // Complete if a complete callback is given
            this.complete();
        }

    }

    /**
     * Parse a CSV input string
     *
     * @function Highcharts.Data#parseCSV
     *
     * @param {Highcharts.DataOptions} [inOptions]
     *        The data options.
     *
     * @return {Array<Array<Highcharts.DataValueType>>}
     *         The parsed columns.
     */
    public parseCSV(inOptions?: DataOptions): NonNullable<Data['columns']> {
        const self = this,
            columns: NonNullable<Data['columns']> = this.columns = [],
            options = inOptions || this.options,
            startColumn = options.startColumn || 0,
            endColumn = options.endColumn || Number.MAX_VALUE,
            dataTypes: Array<Array<string>> = [],
            // We count potential delimiters in the prepass, and use the
            // result as the basis of half-intelligent guesses.
            potDelimiters: Record<string, number> = {
                ',': 0,
                ';': 0,
                '\t': 0
            };

        let csv = options.csv,
            startRow = options.startRow || 0,
            endRow = options.endRow || Number.MAX_VALUE,
            itemDelimiter: string,
            lines,
            rowIt = 0;

        /*
            This implementation is quite verbose. It will be shortened once
            it's stable and passes all the test.

            It's also not written with speed in mind, instead everything is
            very segregated, and there a several redundant loops.
            This is to make it easier to stabilize the code initially.

            We do a pre-pass on the first 4 rows to make some intelligent
            guesses on the set. Guessed delimiters are in this pass counted.

            Auto detecting delimiters
                - If we meet a quoted string, the next symbol afterwards
                  (that's not \s, \t) is the delimiter
                - If we meet a date, the next symbol afterwards is the delimiter

            Date formats
                - If we meet a column with date formats, check all of them to
                  see if one of the potential months crossing 12. If it does,
                  we now know the format

            It would make things easier to guess the delimiter before
            doing the actual parsing.

            General rules:
                - Quoting is allowed, e.g: "Col 1",123,321
                - Quoting is optional, e.g.: Col1,123,321
                - Double quoting is escaping, e.g. "Col ""Hello world""",123
                - Spaces are considered part of the data: Col1 ,123
                - New line is always the row delimiter
                - Potential column delimiters are , ; \t
                - First row may optionally contain headers
                - The last row may or may not have a row delimiter
                - Comments are optionally supported, in which case the comment
                  must start at the first column, and the rest of the line will
                  be ignored
        */

        /**
         * Parse a single row.
         * @internal
         */
        function parseRow(
            columnStr: string,
            rowNumber: number,
            noAdd?: boolean,
            callbacks?: Record<string, Function>
        ): void {
            let i = 0,
                c = '',
                cl = '',
                cn = '',
                token = '',
                actualColumn = 0,
                column = 0;

            /**
             * Read a single character from the column string.
             *
             * @internal
             */
            function read(j: number): void {
                c = columnStr[j];
                cl = columnStr[j - 1];
                cn = columnStr[j + 1];
            }

            /**
             * Push a type to the dataTypes array.
             *
             * @internal
             */
            function pushType(type: string): void {
                if (dataTypes.length < column + 1) {
                    dataTypes.push([type]);
                }
                if (dataTypes[column][dataTypes[column].length - 1] !== type) {
                    dataTypes[column].push(type);
                }
            }

            /**
             * Push a token to the columns array.
             *
             * @internal
             */
            function push(): void {
                if (startColumn > actualColumn || actualColumn > endColumn) {
                    // Skip this column, but increment the column count (#7272)
                    ++actualColumn;
                    token = '';
                    return;
                }

                if (!options.columnTypes) {
                    if (
                        !isNaN(parseFloat(token)) && isFinite(token as any)
                    ) {
                        token = parseFloat(token) as any;
                        pushType('number');
                    } else if (!isNaN(Date.parse(token))) {
                        token = token.replace(/\//g, '-');
                        pushType('date');
                    } else {
                        pushType('string');
                    }
                }

                if (columns.length < column + 1) {
                    columns.push([]);
                }

                if (!noAdd) {
                    // Don't push - if there's a varying amount of columns
                    // for each row, pushing will skew everything down n slots
                    columns[column][rowNumber] = token;
                }

                token = '';
                ++column;
                ++actualColumn;
            }

            if (!columnStr.trim().length) {
                return;
            }

            if (columnStr.trim()[0] === '#') {
                return;
            }

            for (; i < columnStr.length; i++) {
                read(i);

                if (c === '"') {
                    read(++i);

                    while (i < columnStr.length) {
                        if (c === '"' && cl !== '"' && cn !== '"') {
                            break;
                        }

                        if (c !== '"' || (c === '"' && cl !== '"')) {
                            token += c;
                        }

                        read(++i);
                    }

                // Perform "plugin" handling
                } else if (callbacks?.[c]) {
                    if (callbacks[c](c, token)) {
                        push();
                    }

                // Delimiter - push current token
                } else if (c === itemDelimiter) {
                    push();

                // Actual column data
                } else {
                    token += c;
                }
            }

            push();

        }

        /**
         * Attempt to guess the delimiter. We do a separate parse pass here
         * because we need to count potential delimiters softly without making
         * any assumptions.
         * @internal
         */
        function guessDelimiter(lines: Array<string>): string {
            let points = 0,
                commas = 0,
                guessed: string = false as any;

            lines.some(function (
                columnStr: string,
                i: number
            ): (boolean|undefined) {
                let inStr = false,
                    c,
                    cn,
                    cl,
                    token = '';


                // We should be able to detect dateFormats within 13 rows
                if (i > 13) {
                    return true;
                }

                for (let j = 0; j < columnStr.length; j++) {
                    c = columnStr[j];
                    cn = columnStr[j + 1];
                    cl = columnStr[j - 1];

                    if (c === '#') {
                        // Skip the rest of the line - it's a comment
                        return;
                    }

                    if (c === '"') {
                        if (inStr) {
                            if (cl !== '"' && cn !== '"') {
                                while (cn === ' ' && j < columnStr.length) {
                                    cn = columnStr[++j];
                                }

                                // After parsing a string, the next non-blank
                                // should be a delimiter if the CSV is properly
                                // formed.

                                if (typeof potDelimiters[cn] !== 'undefined') {
                                    potDelimiters[cn]++;
                                }

                                inStr = false;
                            }
                        } else {
                            inStr = true;
                        }
                    } else if (typeof potDelimiters[c] !== 'undefined') {

                        token = token.trim();

                        if (!isNaN(Date.parse(token))) {
                            potDelimiters[c]++;
                        } else if (
                            isNaN(token as any) ||
                            !isFinite(token as any)
                        ) {
                            potDelimiters[c]++;
                        }

                        token = '';

                    } else {
                        token += c;
                    }

                    if (c === ',') {
                        commas++;
                    }

                    if (c === '.') {
                        points++;
                    }
                }
            } as any);

            // Count the potential delimiters.
            // This could be improved by checking if the number of delimiters
            // equals the number of columns - 1

            if (potDelimiters[';'] > potDelimiters[',']) {
                guessed = ';';
            } else if (potDelimiters[','] > potDelimiters[';']) {
                guessed = ',';
            } else {
                // No good guess could be made..
                guessed = ',';
            }

            // Try to deduce the decimal point if it's not explicitly set.
            // If both commas or points is > 0 there is likely an issue
            if (!options.decimalPoint) {
                if (points > commas) {
                    options.decimalPoint = '.';
                } else {
                    options.decimalPoint = ',';
                }

                // Apply a new decimal regex based on the presumed decimal sep.
                self.decimalRegex = new RegExp(
                    '^(-?[0-9]+)' +
                    options.decimalPoint +
                    '([0-9]+)$'
                );
            }

            return guessed;
        }

        /**
         * Tries to guess the date format
         *  - Check if either month candidate exceeds 12
         *  - Check if year is missing (use current year)
         *  - Check if a shortened year format is used (e.g. 1/1/99)
         *  - If no guess can be made, the user must be prompted
         * data is the data to deduce a format based on
         * @internal
         */
        function deduceDateFormat(data: Array<string>, limit?: number): string {
            const format = 'YYYY/mm/dd',
                stable = [],
                max: Array<number> = [];

            let thing: DataColumnsArray,
                guessedFormat: Array<string> = [],
                calculatedFormat: string,
                i = 0,
                madeDeduction = false,
                j;

            if (!limit || limit > data.length) {
                limit = data.length;
            }

            for (; i < limit; i++) {
                if (
                    typeof data[i] !== 'undefined' &&
                    data[i]?.length
                ) {
                    thing = data[i]
                        .trim()
                        .replace(/\//g, ' ')
                        .replace(/\-/g, ' ')
                        .replace(/\./g, ' ')
                        .split(' ');

                    guessedFormat = [
                        '',
                        '',
                        ''
                    ];


                    for (j = 0; j < thing.length; j++) {
                        if (j < guessedFormat.length) {
                            thing[j] = parseInt(thing[j] as any, 10);

                            if (thing[j]) {

                                max[j] = (
                                    !max[j] || max[j] < (thing[j] as any)
                                ) ?
                                    (thing[j] as any) :
                                    max[j];

                                if (typeof stable[j] !== 'undefined') {
                                    if (stable[j] !== thing[j]) {
                                        stable[j] = false;
                                    }
                                } else {
                                    stable[j] = thing[j];
                                }

                                if ((thing[j] as any) > 31) {
                                    if ((thing[j] as any) < 100) {
                                        guessedFormat[j] = 'YY';
                                    } else {
                                        guessedFormat[j] = 'YYYY';
                                    }
                                } else if (
                                    (thing[j] as any) > 12 &&
                                    (thing[j] as any) <= 31
                                ) {
                                    guessedFormat[j] = 'dd';
                                    madeDeduction = true;
                                } else if (!guessedFormat[j].length) {
                                    guessedFormat[j] = 'mm';
                                }
                            }
                        }
                    }
                }
            }

            if (madeDeduction) {

                // This handles a few edge cases with hard to guess dates
                for (j = 0; j < stable.length; j++) {
                    if (stable[j] !== false) {
                        if (
                            max[j] > 12 &&
                            guessedFormat[j] !== 'YY' &&
                            guessedFormat[j] !== 'YYYY'
                        ) {
                            guessedFormat[j] = 'YY';
                        }
                    } else if (max[j] > 12 && guessedFormat[j] === 'mm') {
                        guessedFormat[j] = 'dd';
                    }
                }

                // If the middle one is dd, and the last one is dd,
                // the last should likely be year.
                if (
                    guessedFormat.length === 3 &&
                    guessedFormat[1] === 'dd' &&
                    guessedFormat[2] === 'dd'
                ) {
                    guessedFormat[2] = 'YY';
                }

                calculatedFormat = guessedFormat.join('/');

                // If the calculated format is not valid, we need to present an
                // error.
                if (
                    !self.dateFormats[calculatedFormat]
                ) {
                    // This should emit an event instead
                    fireEvent(self, 'deduceDateFailed');
                    return format;
                }

                return calculatedFormat;
            }

            return format;
        }

        if (csv && options.beforeParse) {
            csv = options.beforeParse.call(this, csv, this);
        }

        if (csv) {

            lines = csv
                .replace(/\r\n/g, '\n') // Unix
                .replace(/\r/g, '\n') // Mac
                .split(options.lineDelimiter || '\n');

            if (!startRow || startRow < 0) {
                startRow = 0;
            }

            if (!endRow || endRow >= lines.length) {
                endRow = lines.length - 1;
            }

            if (options.itemDelimiter) {
                itemDelimiter = options.itemDelimiter;
            } else {
                itemDelimiter = guessDelimiter(lines);
            }

            let offset = 0;

            for (rowIt = startRow; rowIt <= endRow; rowIt++) {
                if (lines[rowIt][0] === '#') {
                    offset++;
                } else {
                    parseRow(lines[rowIt], rowIt - startRow - offset);
                }
            }

            if (
                (!options.columnTypes || options.columnTypes.length === 0) &&
                dataTypes.length &&
                dataTypes[0].length &&
                dataTypes[0][1] === 'date' &&
                !options.dateFormat
            ) {
                options.dateFormat = deduceDateFormat(columns[0] as any);
            }


            /// lines.forEach(function (line, rowNo) {
            //    let trimmed = self.trim(line),
            //        isComment = trimmed.indexOf('#') === 0,
            //        isBlank = trimmed === '',
            //        items;

            //    if (
            //        rowNo >= startRow &&
            //        rowNo <= endRow &&
            //        !isComment && !isBlank
            //    ) {
            //        items = line.split(itemDelimiter);
            //        items.forEach(function (item, colNo) {
            //            if (colNo >= startColumn && colNo <= endColumn) {
            //                if (!columns[colNo - startColumn]) {
            //                    columns[colNo - startColumn] = [];
            //                }

            //                columns[colNo - startColumn][activeRowNo] = item;
            //            }
            //        });
            //        activeRowNo += 1;
            //    }
            // });
            //

            this.dataFound();
        }

        return columns;
    }

    /**
     * Parse a HTML table
     *
     * @function Highcharts.Data#parseTable
     */
    public parseTable(): Array<DataColumnsArray> {
        const options = this.options,
            columns = this.columns || [],
            startRow = options.startRow || 0,
            endRow = options.endRow || Number.MAX_VALUE,
            startColumn = options.startColumn || 0,
            endColumn = options.endColumn || Number.MAX_VALUE;

        if (options.table) {
            let table = options.table;

            if (typeof table === 'string') {
                table = doc.getElementById(table) as HTMLTableElement;
            }

            [].forEach.call(table.getElementsByTagName('tr'), (
                tr: HTMLTableRowElement,
                rowNo: number
            ): void => {
                if (rowNo >= startRow && rowNo <= endRow) {
                    [].forEach.call(tr.children, (
                        item: Element,
                        colNo: number
                    ): void => {
                        const row = columns[colNo - startColumn];
                        let i = 1;

                        if (
                            (
                                item.tagName === 'TD' ||
                                item.tagName === 'TH'
                            ) &&
                            colNo >= startColumn &&
                            colNo <= endColumn
                        ) {
                            if (!columns[colNo - startColumn]) {
                                columns[colNo - startColumn] = [];
                            }

                            columns[colNo - startColumn][
                                rowNo - startRow
                            ] = item.textContent;

                            // Loop over all previous indices and make sure
                            // they are nulls, not undefined.
                            while (
                                rowNo - startRow >= i &&
                                row[rowNo - startRow - i] === void 0
                            ) {
                                row[rowNo - startRow - i] = null;
                                i++;
                            }
                        }
                    });
                }
            });

            this.dataFound(); // Continue
        }
        return columns;
    }


    /**
     * Fetch or refetch live data
     *
     * @function Highcharts.Data#fetchLiveData
     *
     * @return {boolean}
     *         The URLs that were tried can be found in the options
     */
    public fetchLiveData(): boolean {
        const data = this,
            chart = this.chart,
            options = this.options,
            maxRetries = 3,
            pollingEnabled = options.enablePolling,
            originalOptions = merge(options),
            // Do not allow polling more than once a second
            updateIntervalMs = getRefreshInterval(options, 1000);

        let currentRetries = 0;

        if (!hasURLOption(options)) {
            return false;
        }

        delete options.csvURL;
        delete options.rowsURL;
        delete options.columnsURL;

        /**
         * Performs a data fetch with optional polling support. Attempts to load
         * data from configured sources in the following order: `csvURL`,
         * `rowsURL`, then `columnsURL`. On success, updates the chart with the
         * received data.
         *
         * @param {boolean} initialFetch
         * Whether this is the initial fetch. When `true`, clears any existing
         * polling timeout and sets the active `liveDataURL` on the chart.
         *
         * @internal
         */
        function performFetch(initialFetch?: boolean): void {

            /**
             * Helper function for doing the data fetch + polling.
             * @internal
             */
            function request(
                url: (string|undefined),
                done: Function,
                tp?: string
            ): boolean {
                if (
                    !url ||
                    !/^(http|\/|\.\/|\.\.\/)/.test(url)
                ) {
                    if (url) {
                        error(`Invalid URL: ${url}`, false, chart);
                    }
                    return false;
                }

                if (initialFetch) {
                    data.stopPolling();
                    chart.liveDataURL = url;
                }

                /**
                 * Schedules the next fetch if polling is enabled and the URL
                 * has not changed since the request was initiated.
                 * @internal
                 */
                function poll(): void {
                    // Poll
                    if (pollingEnabled && chart.liveDataURL === url) {
                        // We need to stop doing this if the URL has changed.
                        // Updating the chart above re-enters `Data#init`,
                        // which may have started a poller of its own. Drop it
                        // so that a single pending timeout is left to keep
                        // track of, and to clear on destroy (#25115).
                        data.stopPolling();
                        data.liveDataTimeout =
                            setTimeout(performFetch, updateIntervalMs);
                    }
                }

                ajax({
                    url: url,
                    dataType: tp || 'json',
                    success: function (
                        res: (string|JSON.Type)
                    ): void {
                        if (data.destroyed) {
                            // The chart was destroyed while the request was
                            // in flight, so there is nothing left to update
                            // (#25115)
                            return;
                        }

                        if (chart?.series) {
                            done(res);
                        }

                        poll();

                    },
                    error: function (
                        xhr: XMLHttpRequest,
                        e: (string|Error)
                    ): void {
                        if (++currentRetries < maxRetries) {
                            poll();
                        }

                        if (!chart.options) {
                            // If the chart is destroyed, ignore the error as
                            // a cancelled request.
                            return;
                        }
                        return error(
                            `Request failed - ${xhr.status} \n` +
                                (typeof e === 'string' ? e : e.message),
                            false,
                            chart
                        );
                    }
                });

                return true;
            }

            if (!request(
                originalOptions.csvURL,
                function (res: string): void {
                    chart.update({ data: { csv: res } });
                },
                'text'
            )) {
                if (!request(originalOptions.rowsURL, function (
                    res: Array<DataColumnsArray>
                ): void {
                    chart.update({
                        data: {
                            rows: res
                        }
                    });
                })) {
                    request(originalOptions.columnsURL, function (
                        res: Array<DataColumnsArray>
                    ): void {
                        chart.update({
                            data: {
                                columns: res
                            }
                        });
                    });
                }
            }
        }

        performFetch(true);

        return hasURLOption(options);
    }


    /**
     * Stop polling for live data, clearing the pending timeout if there is
     * one.
     *
     * @function Highcharts.Data#stopPolling
     * @internal
     */
    public stopPolling(): void {
        if (this.liveDataTimeout !== void 0) {
            internalClearTimeout(this.liveDataTimeout);
            this.liveDataTimeout = void 0;
        }
    }


    /**
     * Parse a Google spreadsheet.
     *
     * @function Highcharts.Data#parseGoogleSpreadsheet
     *
     * @return {boolean}
     *         Always returns false, because it is an intermediate fetch.
     */
    public parseGoogleSpreadsheet(): boolean {
        const data = this,
            options = this.options,
            googleSpreadsheetKey = options.googleSpreadsheetKey,
            chart = this.chart,
            refreshRate = getRefreshInterval(options, 4000);

        /**
         * Form the `values` field after range settings, unless the
         * googleSpreadsheetRange option is set.
         */
        const getRange = (): string => {
            if (options.googleSpreadsheetRange) {
                return options.googleSpreadsheetRange;
            }

            const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
            const start = (alphabet.charAt(options.startColumn || 0) || 'A') +
                ((options.startRow || 0) + 1);

            let end = alphabet.charAt(options.endColumn ?? -1) || 'ZZ';
            if (defined(options.endRow)) {
                end += options.endRow + 1;
            }

            return `${start}:${end}`;
        };

        /**
         * Fetch the actual spreadsheet using XMLHttpRequest.
         * @internal
         */
        function fetchSheet(fn: Function): void {
            const url = [
                'https://sheets.googleapis.com/v4/spreadsheets',
                googleSpreadsheetKey,
                'values',
                getRange(),
                '?alt=json&' +
                'majorDimension=COLUMNS&' +
                'valueRenderOption=UNFORMATTED_VALUE&' +
                'dateTimeRenderOption=FORMATTED_STRING&' +
                'key=' + options.googleAPIKey

            ].join('/');

            ajax({
                url,
                dataType: 'json',
                success: function (json: (string|JSON.Type)): void {
                    if (data.destroyed) {
                        // The chart was destroyed while the request was in
                        // flight, so there is nothing left to update (#25115)
                        return;
                    }

                    fn(json);

                    if (options.enablePolling) {
                        data.liveDataTimeout = setTimeout(
                            function (): void {
                                fetchSheet(fn);
                            },
                            refreshRate
                        );
                    }
                },
                error: function (
                    xhr: XMLHttpRequest,
                    text: (string|Error)
                ): void {
                    if (!chart.options) {
                        // If the chart is destroyed, ignore the error as
                        // a cancelled request.
                        return;
                    }
                    return error(
                        `Request failed - ${xhr.status} \n` +
                            (typeof text === 'string' ? text : text.message),
                        false,
                        chart
                    );
                }
            });
        }

        if (googleSpreadsheetKey) {

            delete options.googleSpreadsheetKey;

            fetchSheet(function (
                json: JSON.Object
            ): (boolean|undefined) {
                // Prepare the data from the spreadsheet
                const columns =
                    json.values as Array<Array<DataValueType>>;

                if (!columns || columns.length === 0) {
                    return false;
                }

                // Find the maximum row count in order to extend shorter columns
                const rowCount = columns.reduce(
                    (rowCount, column): number => Math.max(
                        rowCount,
                        column.length
                    ),
                    0
                );

                // Insert null for empty spreadsheet cells (#5298)
                columns.forEach((column): void => {
                    for (let i = 0; i < rowCount; i++) {
                        if (typeof column[i] === 'undefined') {
                            column[i] = null;
                        }
                    }
                });

                if (chart?.series) {
                    chart.update({
                        data: {
                            columns: columns
                        }
                    });
                } else { // #8245
                    data.columns = columns;
                    data.dataFound();
                }
            });
        }

        // This is an intermediate fetch, so always return false.
        return false;
    }

    /**
     * Trim a string from whitespaces.
     *
     * @function Highcharts.Data#trim
     *
     * @param {string} str
     *        String to trim
     *
     * @param {boolean} [inside=false]
     *        Remove all spaces between numbers.
     *
     * @return {string}
     *         Trimmed string
     */
    public trim(
        str: string,
        inside?: boolean
    ): string {
        if (typeof str === 'string') {
            str = str.replace(/^\s+|\s+$/g, '');

            // Clear white space inside the string, like thousands separators
            if (inside && /[\d\s]+/.test(str)) {
                str = str.replace(/\s/g, '');
            }

            if (this.decimalRegex) {
                str = str.replace(this.decimalRegex, '$1.$2');
            }
        }
        return str;
    }

    /**
     * Parse numeric cells in to number types and date types in to true dates.
     *
     * @function Highcharts.Data#parseTypes
     */
    public parseTypes(): void {
        const columns = this.columns || [];

        let col = columns.length;

        while (col--) {
            this.parseColumn(columns[col], col);
        }
    }

    /**
     * Parse a single column. Set properties like .isDatetime and .isNumeric.
     *
     * @function Highcharts.Data#parseColumn
     *
     * @param {Array<Highcharts.DataValueType>} column
     *        Column to parse
     *
     * @param {number} col
     *        Column index
     */
    public parseColumn(
        column: NonNullable<Data['columns']>[number],
        col: number
    ): void {
        const rawColumns = this.rawColumns,
            columns = this.columns = this.columns || [],
            firstRowAsNames = this.firstRowAsNames,
            isXColumn = this.valueCount?.xColumns.indexOf(col) !== -1,
            backup: DataColumnsArray = [],
            chartOptions = this.chartOptions,
            columnTypes = this.options.columnTypes || [],
            columnType = columnTypes[col],
            forceCategory = (
                isXColumn &&
                (
                    chartOptions?.xAxis &&
                    splat(chartOptions.xAxis)[0].type === 'category'
                )
            ) || columnType === 'string',
            columnHasName = defined(column.name);

        let row = column.length,
            val: DataValueType,
            floatVal,
            trimVal,
            trimInsideVal,
            dateVal,
            diff,
            descending;

        if (!rawColumns[col]) {
            rawColumns[col] = [];
        }
        while (row--) {
            val = backup[row] || column[row];

            trimVal = this.trim(val as any);
            trimInsideVal = this.trim(val as any, true);
            floatVal = parseFloat(trimInsideVal);

            // Set it the first time
            if (typeof rawColumns[col][row] === 'undefined') {
                rawColumns[col][row] = trimVal;
            }

            // Disable number or date parsing by setting the X axis type to
            // category
            if (
                forceCategory ||
                (row === 0 && firstRowAsNames && !columnHasName)
            ) {
                column[row] = '' + trimVal;

            } else if (+trimInsideVal === floatVal) { // Is numeric

                column[row] = floatVal;

                // If the number is greater than milliseconds in a year, assume
                // datetime
                if (
                    floatVal > 365 * 24 * 3600 * 1000 &&
                    columnType !== 'float'
                ) {
                    column.isDatetime = true;
                } else {
                    column.isNumeric = true;
                }

                if (typeof column[row + 1] !== 'undefined') {
                    descending = floatVal > (column[row + 1] as any);
                }

            // String, continue to determine if it is a date string or really a
            // string
            } else {
                if (trimVal?.length) {
                    dateVal = this.parseDate(val as any);
                }

                // Only allow parsing of dates if this column is an x-column
                if (isXColumn && isNumber(dateVal) && columnType !== 'float') {
                    backup[row] = val;
                    column[row] = dateVal;
                    column.isDatetime = true;

                    // Check if the dates are uniformly descending or ascending.
                    // If they are not, chances are that they are a different
                    // time format, so check for alternative.
                    if (typeof column[row + 1] !== 'undefined') {
                        diff = dateVal > (column[row + 1] as any);
                        if (
                            diff !== descending &&
                            typeof descending !== 'undefined' &&
                            this.alternativeFormat
                        ) {
                            this.dateFormat = this.alternativeFormat;
                            row = column.length;
                            this.alternativeFormat =
                                this.dateFormats[this.dateFormat].alternative;
                        }
                        descending = diff;
                    }

                } else { // String
                    column[row] = trimVal === '' ? null : trimVal;
                    if (
                        row !== 0 &&
                        (
                            column.isDatetime ||
                            column.isNumeric
                        )
                    ) {
                        column.mixed = true;
                    }
                }
            }
        }

        // If strings are intermixed with numbers or dates in a parsed column,
        // it is an indication that parsing went wrong or the data was not
        // intended to display as numbers or dates and parsing is too
        // aggressive. Fall back to categories. Demonstrated in the
        // highcharts/demo/column-drilldown sample.
        if (isXColumn && column.mixed) {
            columns[col] = rawColumns[col];
        }
    }

    /**
     * A collection of available date formats, extendable from the outside to
     * support custom date formats.
     *
     * @name Highcharts.Data#dateFormats
     * @type {Highcharts.Dictionary<Highcharts.DataDateFormatObject>}
     */
    public dateFormats: Record<string, DateFormatObject> = {
        'YYYY/mm/dd': {
            regex: /^(\d{4})[\-\/\.](\d{1,2})[\-\/\.](\d{1,2})$/,
            parser: function (match: (RegExpMatchArray|null)): number {
                return (
                    match ?
                        Date.UTC(+match[1], +match[2] - 1, +match[3]) :
                        NaN
                );
            }
        },
        'dd/mm/YYYY': {
            regex: /^(\d{1,2})[\-\/\.](\d{1,2})[\-\/\.](\d{4})$/,
            parser: function (match: (RegExpMatchArray|null)): number {
                return (
                    match ?
                        Date.UTC(+match[3], +match[2] - 1, +match[1]) :
                        NaN
                );
            },
            alternative: 'mm/dd/YYYY' // Different format with the same regex
        },
        'mm/dd/YYYY': {
            regex: /^(\d{1,2})[\-\/\.](\d{1,2})[\-\/\.](\d{4})$/,
            parser: function (match: (RegExpMatchArray|null)): number {
                return (
                    match ?
                        Date.UTC(+match[3], +match[1] - 1, +match[2]) :
                        NaN
                );
            }
        },
        'dd/mm/YY': {
            regex: /^(\d{1,2})[\-\/\.](\d{1,2})[\-\/\.](\d{2})$/,
            parser: function (match: (RegExpMatchArray|null)): number {
                if (!match) {
                    return NaN;
                }

                const d = new Date();

                let year = +match[3];

                if (year > (d.getFullYear() - 2000)) {
                    year += 1900;
                } else {
                    year += 2000;
                }

                return Date.UTC(year, +match[2] - 1, +match[1]);
            },
            alternative: 'mm/dd/YY' // Different format with the same regex
        },
        'mm/dd/YY': {
            regex: /^(\d{1,2})[\-\/\.](\d{1,2})[\-\/\.](\d{2})$/,
            parser: function (match: (RegExpMatchArray|null)): number {
                return (
                    match ?
                        Date.UTC(
                            +match[3] + 2000,
                            +match[1] - 1,
                            +match[2]
                        ) :
                        NaN
                );
            }
        }
    };

    /**
     * Parse a date and return it as a number. Overridable through
     * `options.parseDate`.
     *
     * @function Highcharts.Data#parseDate
     */
    public parseDate(val: string): number {
        const parseDate = this.options.parseDate;

        let ret,
            key,
            format,
            dateFormat = this.options.dateFormat || this.dateFormat,
            match;

        if (parseDate) {
            ret = parseDate(val);

        } else if (parseDate === false) {
            ret = val;

        } else if (typeof val === 'string') {
            // Auto-detect the date format the first time
            if (!dateFormat) {
                for (key in this.dateFormats) { // eslint-disable-line guard-for-in
                    format = this.dateFormats[key];
                    match = val.match(format.regex);
                    if (match) {
                        this.dateFormat = dateFormat = key;
                        this.alternativeFormat = format.alternative;
                        ret = format.parser(match);
                        break;
                    }
                }
            // Next time, use the one previously found
            } else {
                format = this.dateFormats[dateFormat];


                if (!format) {
                    // The selected format is invalid
                    format = this.dateFormats['YYYY/mm/dd'];
                }

                match = val.match(format.regex);
                if (match) {
                    ret = format.parser(match);
                }

            }
            // Fall back to Date.parse
            if (!match) {
                ret = new Time().parse(val);
            }
        }
        return ret as any;
    }

    /**
     * Get the parsed data in a form that we can apply directly to the
     * `series.data` config. Array positions can be mapped using the
     * `series.keys` option.
     *
     * @example
     * const data = Highcharts.data({
     *   csv: document.getElementById('data').innerHTML
     * }).getData();
     *
     * @function Highcharts.Data#getData
     *
     * @return {Array<Array<DataValueType>>|undefined} Data rows
     */
    public getData(): (Array<DataColumnsArray>|undefined) {
        if (this.columns) {
            return this.rowsToColumns(this.columns)?.slice(1);
        }
    }

    /**
     * Return a DataTable with the parsed data
     *
     * @example
     * const csv = await fetch(
     *   'https://www.example.com/sample-data.csv'
     * ).then(result => result.text());
     * const dataTable = new Highcharts.Data({ csv }).getDataTable();
     *
     * @sample highcharts/data/getdatatable
     *
     * @function Highcharts.Data#getDataTable
     *
     * @since 13.0.0
     * @return {Highcharts.DataTable} DataTable with the parsed data
     */
    public getDataTable(): DataTableCore {
        return new DataTableCore({
            columns: Object.values(this.columns || [])
                .reduce((dtColumns, dtColumn): DataTableCore['columns'] => {
                    // To avoid shifting the original column, create a copy
                    const column = dtColumn.slice(),
                        columnId = column.shift();
                    if (
                        typeof columnId === 'string' ||
                        typeof columnId === 'number'
                    ) {
                        dtColumns[columnId] = column;
                    }
                    return dtColumns;
                }, {} as DataTableCore['columns'])
        });
    }

    /**
     * A hook for working directly on the parsed columns
     *
     * @function Highcharts.Data#parsed
     */
    public parsed(): (boolean|undefined) {
        if (this.options.parsed) {
            return this.options.parsed.call(this, this.columns as any, this);
        }
    }

    /**
     * If a complete callback function is provided in the options, interpret the
     * columns into a Highcharts options object.
     *
     * The function requires that the context has the `valueCount` property set.
     *
     * @function Highcharts.Data#complete
     * @internal
     */
    public complete(this: Data & { valueCount: DataValueCountObject }): void {
        const columns = this.columns = this.columns || [],
            xColumns = [],
            options = this.options,
            allSeriesBuilders: SeriesBuilder[] = [];

        let type: XAxisOptions['type'] = 'linear',
            series: Array<SeriesOptions>,
            data: SeriesOptions['data'],
            i: number,
            j: number,
            r: number,
            seriesIndex,
            chartOptions: Partial<Options>,
            builder: SeriesBuilder,
            freeIndexes,
            typeCol,
            index: number;

        xColumns.length = columns.length;
        if (options.complete || options.afterComplete) {

            // Get the names and shift the top row
            if (this.firstRowAsNames) {
                for (i = 0; i < columns.length; i++) {
                    const curCol = columns[i];
                    if (!defined(curCol.name)) {
                        curCol.name = (curCol.shift() ?? '').toString();
                    }
                }
            }

            // Use the next columns for series
            series = [];
            freeIndexes = getFreeIndexes(
                columns?.length || 0,
                this.valueCount.seriesBuilders
            );

            // Populate defined series
            for (
                seriesIndex = 0;
                seriesIndex < this.valueCount.seriesBuilders.length;
                seriesIndex++
            ) {
                builder = this.valueCount.seriesBuilders[seriesIndex];

                // If the builder can be populated with remaining columns, then
                // add it to allBuilders
                if (builder.populateColumns(freeIndexes)) {
                    allSeriesBuilders.push(builder);
                }
            }

            // Populate dynamic series
            while (freeIndexes.length > 0) {
                builder = new SeriesBuilder();
                builder.addColumnReader(0, 'x');

                // Mark index as used (not free)
                index = freeIndexes.indexOf(0);
                if (index !== -1) {
                    freeIndexes.splice(index, 1);
                }

                for (i = 0; i < this.valueCount.global; i++) {
                    // Create and add a column reader for the next free column
                    // index
                    builder.addColumnReader(
                        void 0,
                        this.valueCount.globalPointArrayMap[i]
                    );
                }

                // If the builder can be populated with remaining columns, then
                // add it to allBuilders
                if (builder.populateColumns(freeIndexes)) {
                    allSeriesBuilders.push(builder);
                }
            }

            // Get the data-type from the first series x column
            if (
                allSeriesBuilders.length > 0 &&
                allSeriesBuilders[0].readers.length > 0
            ) {
                typeCol = columns?.[
                    allSeriesBuilders[0].readers[0].columnIndex ?? -1
                ];
                if (typeof typeCol !== 'undefined') {
                    if (typeCol.isDatetime) {
                        type = 'datetime';
                    } else if (!typeCol.isNumeric) {
                        type = 'category';
                    }
                }
            }
            // Axis type is category, then the "x" column should be called
            // "name"
            if (type === 'category') {
                for (
                    seriesIndex = 0;
                    seriesIndex < allSeriesBuilders.length;
                    seriesIndex++
                ) {
                    builder = allSeriesBuilders[seriesIndex];
                    for (r = 0; r < builder.readers.length; r++) {
                        if (builder.readers[r].configName === 'x') {
                            builder.readers[r].configName = 'name';
                        }
                    }
                }
            }

            // Read data for all builders
            for (
                seriesIndex = 0;
                seriesIndex < allSeriesBuilders.length;
                seriesIndex++
            ) {
                builder = allSeriesBuilders[seriesIndex];

                // Iterate down the cells of each column and add data to the
                // series
                data = [];
                for (j = 0; j < columns[0].length; j++) {
                    data[j] = builder.read(columns, j);
                }

                // Add the series
                series[seriesIndex] = {
                    data,
                    pointStart: data[0] && (builder.pointIsArray ?
                        (data[0] as Array<number>)?.[0] :
                        (data[0] as Record<string, number>)?.x
                    ) || void 0
                };
                if (builder.name) {
                    series[seriesIndex].name = builder.name;
                }
                if (type === 'category') {
                    series[seriesIndex].turboThreshold = 0;
                    series[seriesIndex].pointStart = 0;
                }
            }

            // Do the callback
            chartOptions = { series };

            // Prepare the axis options
            if (
                type === 'linear' && (
                    !this.xAxisOptions ||
                    this.xAxisOptions.type === type
                )
            ) {
                // Clear default value ('linear') if it is not changing the
                // axis type to avoid loosing animation
                type = this.xAxisOptions = void 0;
            } else {
                this.xAxisOptions = { type };
                if (type === 'category') {
                    this.xAxisOptions.uniqueNames = false;
                }
            }

            // Merge the xAxisOptions for the standalone Data module
            if (!this.chart) {
                merge(true, chartOptions, { xAxis: this.xAxisOptions || {} });
            }

            options.complete?.(chartOptions);

            // The afterComplete hook is used internally to avoid conflict with
            // the externally available complete option.
            options.afterComplete?.(this, chartOptions);
        }
    }

    /**
     * Sets properties directly on the xAxis object.
     *
     * @internal
     */
    public xAxisUpdateHandler(axis: Axis): void {
        const options = this.xAxisOptions;

        if (!options) {
            return;
        }

        // Set the axis properties if not blocked by the axis options that could
        // have changed in the update event.
        if (!axis.options.type && options.type) {
            axis.type = options.type;
        }
        if (
            !axis.options.uniqueNames &&
            options.uniqueNames === false
        ) {
            axis.uniqueNames = options.uniqueNames;
        }
    }

    /**
     * Updates the chart with new data options.
     *
     * @function Highcharts.Data#update
     *
     * @param {Highcharts.DataOptions} options
     *        The new data options.
     *
     * @param {boolean} [redraw=true]
     *        Whether to redraw the chart after the new options are set.
     */
    public update(
        options: DataOptions,
        redraw?: boolean
    ): void {
        const chart = this.chart,
            chartOptions = chart.options;

        if (options) {
            // Set the complete handler
            options.afterComplete = function (
                dataInstance: Data,
                dataChartOptions?: Partial<Options>
            ): void {
                if (!dataChartOptions) {
                    return;
                }

                // Avoid setting axis options unless they change. Running
                // Axis.update will cause the whole structure to be
                // destroyed and rebuilt, and animation is lost.
                const xAxis = chart.xAxis[0],
                    xAxisOptions = dataInstance.xAxisOptions;

                // Update axis if xAxisOptions are different from the current
                // and not blocked by the axis options.
                if (xAxisOptions && xAxis && (
                    (xAxis.type !== xAxisOptions.type && !xAxis.options.type) ||
                    (
                        xAxis.uniqueNames &&
                        xAxisOptions.uniqueNames === false &&
                        xAxis.options.uniqueNames === void 0
                    )
                )) {
                    xAxis.update({}, false);
                } else {
                    // Prefer smooth points update when no axis update
                    (dataChartOptions?.series || []).forEach(function (
                        seriesOptions: SeriesOptions
                    ): void {
                        delete seriesOptions.pointStart;
                    });
                }

                chart.update(dataChartOptions, redraw, true);
            };
            // Apply it
            merge(true, chartOptions.data, options);

            // Reset columns if fetching spreadsheet, to force a re-fetch
            if (chartOptions.data?.googleSpreadsheetKey && !options.columns) {
                delete chartOptions.data.columns;
            }

            this.init(chartOptions.data || {}, chartOptions);
        }
    }
}

// Fire 1st xAxis properties modifier after the options are set.
addEvent(
    Axis,
    'afterSetType',
    function (): void {
        // Target first xAxis only
        if (
            this.isXAxis &&
            // Init or update
            (!this.chart.xAxis.length || this.chart.xAxis[0] === this)
        ) {
            this.chart.data?.xAxisUpdateHandler(this);
        }
    },
    // Do this before the DataTimeAxis composition is added
    { order: 0 }
);

// Stop live-data polling when the owning chart is destroyed.
addEvent(
    Chart,
    'destroy',
    function (): void {
        const data = this.data;

        if (data?.liveDataTimeout !== void 0) {
            internalClearTimeout(data.liveDataTimeout);
            data.liveDataTimeout = void 0;
        }
    }
);

// Extend Chart.init so that the Chart constructor accepts a new configuration
// option group, data.
addEvent(
    Chart,
    'init',
    function (
        e: Event & {
            args: [
                (Partial<Options>|undefined),
                (Chart.CallbackFunction|undefined)
            ];
        }
    ): void {
        const chart = this,
            callback = e.args[1],
            defaultDataOptions = getOptions().data;

        let userOptions: Partial<Options> = (e.args[0] || {});

        if (
            (defaultDataOptions || userOptions && userOptions.data) &&
            !chart.hasDataDef
        ) {
            chart.hasDataDef = true;
            /**
             * The data parser for this chart.
             *
             * @requires modules/data
             * @name Highcharts.Chart#data
             * @type {Highcharts.Data|undefined}
             */

            const dataOptions = merge(defaultDataOptions, userOptions.data);

            chart.data = new Data(extend(dataOptions, {
                afterComplete: function (
                    dataInstance: Data,
                    dataOptions?: Partial<Options>
                ): void {
                    let i, series;

                    // Merge series configs
                    if (
                        Object.hasOwnProperty.call(
                            userOptions,
                            'series'
                        )
                    ) {
                        if (typeof userOptions.series === 'object') {
                            i = Math.max(
                                userOptions.series.length,
                                dataOptions?.series?.length ?? 0
                            );
                            while (i--) {
                                series = userOptions.series[i] || {};
                                userOptions.series[i] = merge(
                                    series,
                                    dataOptions?.series?.[i] ?? {}
                                );
                            }
                        } else { // Allow merging in dataOptions.series (#2856)
                            delete userOptions.series;
                        }
                    }

                    // Do the merge
                    userOptions = merge(dataOptions, userOptions);

                    // Register for access in events (Axis' afterSetOptions)
                    chart.data = dataInstance;

                    // Run chart.init again
                    chart.init(userOptions, callback);
                }
            }), userOptions, chart);

            e.preventDefault();
        }
    }
);

// Stop live data polling when the chart goes away, so that no request is
// fired and no response is handled after teardown (#25115).
addEvent(
    Chart,
    'destroy',
    function (): void {
        const data = this.data;

        if (data) {
            data.destroyed = true;
            data.stopPolling();
        }
    }
);

/**
 * Creates a new SeriesBuilder. A SeriesBuilder consists of a number
 * of ColumnReaders that reads columns and give them a name.
 * Ex: A series builder can be constructed to read column 3 as 'x' and
 * column 7 and 8 as 'y1' and 'y2'.
 * The output would then be points/rows of the form {x: 11, y1: 22, y2: 33}
 *
 * The name of the builder is taken from the second column. In the above
 * example it would be the column with index 7.
 *
 * @internal
 * @class
 * @name SeriesBuilder
 */
class SeriesBuilder {
    /* eslint-disable no-invalid-this */
    public readers: Array<SeriesBuilderReaderObject> = [];
    public pointIsArray: boolean = true;
    /* eslint-enable no-invalid-this */

    /** @internal */
    public name?: string;

    /**
     * Populates readers with column indexes. A reader can be added without
     * a specific index and for those readers the index is taken sequentially
     * from the free columns (this is handled by the ColumnCursor instance).
     *
     * @function SeriesBuilder#populateColumns
     */
    public populateColumns(freeIndexes: Array<number>): boolean {
        const builder = this;

        let enoughColumns = true;

        // Loop each reader and give it an index if its missing.
        // The freeIndexes.shift() will return undefined if there
        // are no more columns.
        builder.readers.forEach((reader): void => {
            if (typeof reader.columnIndex === 'undefined') {
                reader.columnIndex = freeIndexes.shift();
            }
        });

        // Now, all readers should have columns mapped. If not
        // then return false to signal that this series should
        // not be added.
        builder.readers.forEach((reader): void => {
            if (typeof reader.columnIndex === 'undefined') {
                enoughColumns = false;
            }
        });

        return enoughColumns;
    }

    /**
     * Reads a row from the dataset and returns a point or array depending
     * on the names of the readers.
     *
     * @function SeriesBuilder#read<T>
     */
    public read <T>(
        columns: Array<Array<T>>,
        rowIndex: number
    ): (Array<T>|Record<string, T>) {
        const builder = this,
            pointIsArray = builder.pointIsArray,
            point = pointIsArray ? [] as Array<T> : {} as Record<string, T>;

        // Loop each reader and ask it to read its value.
        // Then, build an array or point based on the readers names.
        builder.readers.forEach((reader): void => {
            const value = columns[reader.columnIndex as any][rowIndex];

            if (pointIsArray) {
                (point as any).push(value);
            } else {
                if (reader.configName.indexOf('.') > 0) {
                    // Handle nested property names
                    Point.prototype.setNestedProperty(
                        point, value, reader.configName
                    );
                } else {
                    (point as any)[reader.configName] = value;
                }
            }
        });

        // The name comes from the first column (excluding the x column)
        if (typeof this.name === 'undefined' && builder.readers.length >= 2) {
            const columnIndexes: number[] = [];

            builder.readers.forEach(function (reader): void {
                if (
                    reader.configName === 'x' ||
                    reader.configName === 'name' ||
                    reader.configName === 'y'
                ) {
                    if (typeof reader.columnIndex !== 'undefined') {
                        columnIndexes.push(reader.columnIndex);
                    }
                }
            });

            if (columnIndexes.length >= 2) {
                // Remove the first one (x col)
                columnIndexes.shift();

                // Sort the remaining
                columnIndexes.sort(function (a: number, b: number): number {
                    return a - b;
                });
            }
            // Now use the lowest index as name column
            this.name = (columns[columnIndexes.shift() ?? 0] as any).name;
        }

        return point;
    }

    /**
     * Creates and adds ColumnReader from the given columnIndex and configName.
     * ColumnIndex can be undefined and in that case the reader will be given
     * an index when columns are populated.
     *
     * @function SeriesBuilder#addColumnReader
     */
    public addColumnReader(
        columnIndex: (number|undefined),
        configName: string
    ): void {
        this.readers.push({
            columnIndex: columnIndex,
            configName: configName
        });

        if (!(
            configName === 'x' ||
            configName === 'y' ||
            typeof configName === 'undefined'
        )) {
            this.pointIsArray = false;
        }
    }

    /**
     * Returns an array of column indexes that the builder will use when
     * reading data.
     *
     * @function SeriesBuilder#getReferencedColumnIndexes
     */
    public getReferencedColumnIndexes(): Array<number> {
        const referencedColumnIndexes = [];

        let i,
            columnReader;

        for (i = 0; i < this.readers.length; i = i + 1) {
            columnReader = this.readers[i];
            if (typeof columnReader.columnIndex !== 'undefined') {
                referencedColumnIndexes.push(columnReader.columnIndex);
            }
        }

        return referencedColumnIndexes;
    }

    /**
     * Returns true if the builder has a reader for the given configName.
     *
     * @function SeriesBuilder#hasReader
     */
    public hasReader(configName: string): (boolean|undefined) {
        let i, columnReader;

        for (i = 0; i < this.readers.length; i = i + 1) {
            columnReader = this.readers[i];
            if (columnReader.configName === configName) {
                return true;
            }
        }
        // Else return undefined
    }
}

/* *
 *
 *  Default Export
 *
 * */

export default Data;

/* *
 *
 *  API Declarations
 *
 * */

/**
 * Callback function to modify the CSV before parsing it by the data module.
 *
 * @callback Highcharts.DataBeforeParseCallbackFunction
 *
 * @param {string} csv
 *        The CSV to modify.
 *
 * @param {Highcharts.Data} ctx
 *        The Data instance.
 *
 * @return {string}
 *         The CSV to parse.
 */

/**
 * Callback function that gets called after parsing data.
 *
 * @callback Highcharts.DataCompleteCallbackFunction
 *
 * @param {Highcharts.Options} chartOptions
 *        The chart options that were used.
 */

/**
 * The final parsed columns.
 *
 * @name Highcharts.Data#columns
 * @type {Array<Array<Highcharts.DataValueType>>|undefined}
 */

/**
 * Callback function that returns the corresponding Date object to a match.
 *
 * @callback Highcharts.DataDateFormatCallbackFunction
 *
 * @param {Array<number>} match
 *
 * @return {number}
 */

/**
 * Structure for alternative date formats to parse.
 *
 * @interface Highcharts.DataDateFormatObject
 *//**
 * @name Highcharts.DataDateFormatObject#alternative
 * @type {string|undefined}
 *//**
 * @name Highcharts.DataDateFormatObject#parser
 * @type {Highcharts.DataDateFormatCallbackFunction}
 *//**
 * @name Highcharts.DataDateFormatObject#regex
 * @type {global.RegExp}
 */

/**
 * Possible types for a data item in a column or row.
 *
 * @typedef {number|string|null} Highcharts.DataValueType
 */

/**
 * Callback function to parse string representations of dates into
 * JavaScript timestamps (milliseconds since 1.1.1970).
 *
 * @callback Highcharts.DataParseDateCallbackFunction
 *
 * @param {string} dateValue
 *
 * @return {number}
 *         Timestamp (milliseconds since 1.1.1970) as integer for Date class.
 */

/**
 * Callback function to access the parsed columns, the two-dimensional
 * input data array directly, before they are interpreted into series
 * data and categories.
 *
 * @callback Highcharts.DataParsedCallbackFunction
 *
 * @param {Array<Array<Highcharts.DataValueType>>} columns
 *        The parsed columns by the data module.
 * @param {Highcharts.Data} ctx
 *        The Data object instance.
 *
 * @return {boolean|undefined}
 *         Return `false` to stop completion, or call `this.complete()` to
 *         continue async.
 */

/* *
 *
 *  API Options
 *
 * */

/**
 * The Data module provides a simplified interface for adding data to
 * a chart from sources like CVS, HTML tables or grid views. See also
 * the [tutorial article on the Data module](
 * https://www.highcharts.com/docs/working-with-data/data-module).
 *
 * It requires the `modules/data.js` file to be loaded.
 *
 * Please note that the default way of adding data in Highcharts, without
 * the need of a module, is through the [series._type_.data](#series.line.data)
 * option.
 *
 * @sample {highcharts} highcharts/demo/column-parsed/
 *         HTML table
 * @sample {highcharts} highcharts/data/csv/
 *         CSV
 *
 * @since     4.0
 * @requires  modules/data
 * @apioption data
 */

/**
 * A callback function to modify the CSV before parsing it. Returns the modified
 * string.
 *
 * @sample {highcharts} highcharts/demo/line-csv/
 *         Modify CSV before parse
 *
 * @type      {Highcharts.DataBeforeParseCallbackFunction}
 * @since     6.1
 * @apioption data.beforeParse
 */

/**
 * A two-dimensional array representing the input data on tabular form.
 * This input can be used when the data is already parsed, for example
 * from a grid view component. Each cell can be a string or number.
 * If not switchRowsAndColumns is set, the columns are interpreted as
 * series.
 *
 * @see [data.rows](#data.rows)
 *
 * @sample {highcharts} highcharts/data/columns/
 *         Columns
 *
 * @type      {Array<Array<Highcharts.DataValueType>>}
 * @since     4.0
 * @apioption data.columns
 */

/**
 * An array option that specifies the data type for each column in the series
 * loaded within the data module.
 *
 * Possible values: `"string"`, `"number"`, `"float"`, `"date"`.
 *
 * @sample {highcharts|highstock} highcharts/data/column-types/
 *         X-axis categories based on CSV data
 * @sample {highmaps} highcharts/data/column-types-map/
 *         Map chart created with fips from CSV
 *
 * @type       {Array<'string'|'number'|'float'|'date'>}
 * @since      11.3.0
 * @validvalue ["string", "number", "float", "date"]
 * @apioption  data.columnTypes
 */

/**
 * The callback that is evaluated when the data is finished loading,
 * optionally from an external source, and parsed. The first argument
 * passed is a finished chart options object, containing the series.
 * These options can be extended with additional options and passed
 * directly to the chart constructor.
 *
 * @see [data.parsed](#data.parsed)
 *
 * @sample {highcharts} highcharts/data/complete/
 *         Modify data on complete
 *
 * @type      {Highcharts.DataCompleteCallbackFunction}
 * @since     4.0
 * @apioption data.complete
 */

/**
 * A comma delimited string to be parsed. Related options are [startRow](
 * #data.startRow), [endRow](#data.endRow), [startColumn](#data.startColumn)
 * and [endColumn](#data.endColumn) to delimit what part of the table
 * is used. The [lineDelimiter](#data.lineDelimiter) and [itemDelimiter](
 * #data.itemDelimiter) options define the CSV delimiter formats.
 *
 * The built-in CSV parser doesn't support all flavours of CSV, so in
 * some cases it may be necessary to use an external CSV parser. See
 * [this example](https://jsfiddle.net/highcharts/u59176h4/) of parsing
 * CSV through the MIT licensed [Papa Parse](http://papaparse.com/)
 * library.
 *
 * @sample {highcharts} highcharts/data/csv/
 *         Data from CSV
 *
 * @type      {string}
 * @since     4.0
 * @apioption data.csv
 */

/**
 * Which of the predefined date formats in Date.prototype.dateFormats
 * to use to parse date values. Defaults to a best guess based on what
 * format gives valid and ordered dates. Valid options include: `YYYY/mm/dd`,
 * `dd/mm/YYYY`, `mm/dd/YYYY`, `dd/mm/YY`, `mm/dd/YY`.
 *
 * @see [data.parseDate](#data.parseDate)
 *
 * @sample {highcharts} highcharts/data/dateformat-auto/
 *         Best guess date format
 *
 * @type       {string}
 * @since      4.0
 * @validvalue ["YYYY/mm/dd", "dd/mm/YYYY", "mm/dd/YYYY", "dd/mm/YYYY",
 *             "dd/mm/YY", "mm/dd/YY"]
 * @apioption  data.dateFormat
 */

/**
 * The decimal point used for parsing numbers in the CSV.
 *
 * If both this and data.delimiter is set to `undefined`, the parser will
 * attempt to deduce the decimal point automatically.
 *
 * @sample {highcharts} highcharts/data/delimiters/
 *         Comma as decimal point
 *
 * @type      {string}
 * @default   .
 * @since     4.1.0
 * @apioption data.decimalPoint
 */

/**
 * In tabular input data, the last column (indexed by 0) to use. Defaults
 * to the last column containing data.
 *
 * @sample {highcharts} highcharts/data/start-end/
 *         Limited data
 *
 * @type      {number}
 * @since     4.0
 * @apioption data.endColumn
 */

/**
 * In tabular input data, the last row (indexed by 0) to use. Defaults
 * to the last row containing data.
 *
 * @sample {highcharts} highcharts/data/start-end/
 *         Limited data
 *
 * @type      {number}
 * @since     4.0.4
 * @apioption data.endRow
 */

/**
 * Whether to use the first row in the data set as series names.
 *
 * @sample {highcharts} highcharts/data/start-end/
 *         Don't get series names from the CSV
 * @sample {highstock} highcharts/data/start-end/
 *         Don't get series names from the CSV
 *
 * @type      {boolean}
 * @default   true
 * @since     4.1.0
 * @product   highcharts highstock gantt
 * @apioption data.firstRowAsNames
 */

/**
 * The Google Spreadsheet API key required for access generated at [API Services
 * / Credentials](https://console.cloud.google.com/apis/credentials). See a
 * comprehensive tutorial for setting up the key at the
 * [Hands-On Data Visualization](https://handsondataviz.org/google-sheets-api-key.html)
 * book website.
 *
 * @sample {highcharts} highcharts/data/google-spreadsheet/
 *         Load a Google Spreadsheet
 *
 * @type      {string}
 * @since     9.2.2
 * @apioption data.googleAPIKey
 */

/**
 * The key or `spreadsheetId` value for a Google Spreadsheet to load. See
 * [developers.google.com](https://developers.google.com/sheets/api/guides/concepts)
 * for how to find the `spreadsheetId`.
 *
 * In order for Google Sheets to load, a valid [googleAPIKey](#data.googleAPIKey)
 * must also be given.
 *
 * @sample {highcharts} highcharts/data/google-spreadsheet/
 *         Load a Google Spreadsheet
 *
 * @type      {string}
 * @since     4.0
 * @apioption data.googleSpreadsheetKey
 */

/**
 * The Google Spreadsheet `range` to use in combination with
 * [googleSpreadsheetKey](#data.googleSpreadsheetKey). See
 * [developers.google.com](https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/get)
 * for details.
 *
 * If given, it takes precedence over `startColumn`, `endColumn`, `startRow` and
 * `endRow`.
 *
 * ```js
 * googleSpreadsheetRange: 'Fruit Consumption' // Load a named worksheet
 * googleSpreadsheetRange: 'A:Z' // Load columns A to Z
 * ```
 *
 * @sample {highcharts} highcharts/data/google-spreadsheet/
 *         Load a Google Spreadsheet
 *
 * @type      {string|undefined}
 * @since     9.2.2
 * @apioption data.googleSpreadsheetRange
 */

/**
 * No longer works since v9.2.2, that uses Google Sheets API v4. Instead, use
 * the [googleSpreadsheetRange](#data.googleSpreadsheetRange) option to load a
 * specific sheet.
 *
 * @deprecated 9.2.2
 * @type      {string}
 * @since     4.0
 * @apioption data.googleSpreadsheetWorksheet
 */

/**
 * Item or cell delimiter for parsing CSV. Defaults to the tab character
 * `\t` if a tab character is found in the CSV string, if not it defaults
 * to `,`.
 *
 * If this is set to false or undefined, the parser will attempt to deduce
 * the delimiter automatically.
 *
 * @sample {highcharts} highcharts/data/delimiters/
 *         Delimiters
 *
 * @type      {string}
 * @since     4.0
 * @apioption data.itemDelimiter
 */

/**
 * Line delimiter for parsing CSV.
 *
 * @sample {highcharts} highcharts/data/delimiters/
 *         Delimiters
 *
 * @type      {string}
 * @default   \n
 * @since     4.0
 * @apioption data.lineDelimiter
 */

/**
 * A callback function to access the parsed columns, the two-dimensional
 * input data array directly, before they are interpreted into series
 * data and categories. Return `false` to stop completion, or call
 * `this.complete()` to continue async.
 *
 * @see [data.complete](#data.complete)
 *
 * @sample {highcharts} highcharts/data/parsed/
 *         Modify data after parse
 *
 * @type      {Highcharts.DataParsedCallbackFunction}
 * @since     4.0
 * @apioption data.parsed
 */

/**
 * A callback function to parse string representations of dates into JavaScript
 * timestamps. Should return an integer timestamp on success.
 *
 * Set `false` to disable date parsing. Highcharts supports internal date
 * parsing as of v12.
 *
 * @see [dateFormat](#data.dateFormat)
 *
 * @type      {Highcharts.DataParseDateCallbackFunction|false}
 * @since     4.0
 * @apioption data.parseDate
 */

/**
 * The same as the columns input option, but defining rows instead of
 * columns.
 *
 * @see [data.columns](#data.columns)
 *
 * @sample {highcharts} highcharts/data/rows/
 *         Data in rows
 *
 * @type      {Array<Array<Highcharts.DataValueType>>}
 * @since     4.0
 * @apioption data.rows
 */

/**
 * An array containing dictionaries for each series. A dictionary exists of
 * Point property names as the key and the CSV column index as the value.
 *
 * @sample {highcharts} highcharts/data/seriesmapping-label/
 *         Label from data set
 *
 * @type      {Array<Highcharts.Dictionary<number>>}
 * @since     4.0.4
 * @apioption data.seriesMapping
 */

/**
 * In tabular input data, the first column (indexed by 0) to use.
 *
 * @sample {highcharts} highcharts/data/start-end/
 *         Limited data
 *
 * @type      {number}
 * @default   0
 * @since     4.0
 * @apioption data.startColumn
 */

/**
 * In tabular input data, the first row (indexed by 0) to use.
 *
 * @sample {highcharts} highcharts/data/start-end/
 *         Limited data
 *
 * @type      {number}
 * @default   0
 * @since     4.0
 * @apioption data.startRow
 */

/**
 * Switch rows and columns of the input data, so that `this.columns`
 * effectively becomes the rows of the data set, and the rows are interpreted
 * as series.
 *
 * @sample {highcharts} highcharts/data/switchrowsandcolumns/
 *         Switch rows and columns
 *
 * @type      {boolean}
 * @default   false
 * @since     4.0
 * @apioption data.switchRowsAndColumns
 */

/**
 * An HTML table or the id of such to be parsed as input data. Related
 * options are `startRow`, `endRow`, `startColumn` and `endColumn` to
 * delimit what part of the table is used.
 *
 * @sample {highcharts} highcharts/demo/column-parsed/
 *         Parsed table
 *
 * @type      {string|global.HTMLElement}
 * @since     4.0
 * @apioption data.table
 */

/**
 * An URL to a remote CSV dataset. Will be fetched when the chart is created
 * using Ajax.
 *
 * @sample highcharts/demo/livedata-columns
 *         Categorized bar chart with CSV and live polling
 * @sample highcharts/data/livedata-csv
 *         Time based line chart with CSV and live polling
 *
 * @type      {string}
 * @apioption data.csvURL
 */

/**
 * A URL to a remote JSON dataset, structured as a row array.
 * Will be fetched when the chart is created using Ajax.
 *
 * @sample highcharts/data/livedata-rows
 *         Rows with live polling
 *
 * @type      {string}
 * @apioption data.rowsURL
 */

/**
 * A URL to a remote JSON dataset, structured as a column array.
 * Will be fetched when the chart is created using Ajax.
 *
 * @sample highcharts/demo/livedata-columns
 *         Columns with live polling
 *
 * @type      {string}
 * @apioption data.columnsURL
 */

/**
 * Sets the refresh rate for data polling when importing remote dataset by
 * setting [data.csvURL](data.csvURL), [data.rowsURL](data.rowsURL),
 * [data.columnsURL](data.columnsURL), or
 * [data.googleSpreadsheetKey](data.googleSpreadsheetKey).
 *
 * Note that polling must be enabled by setting
 * [data.enablePolling](data.enablePolling) to true.
 *
 * The value is the number of seconds between pollings.
 * It cannot be set to less than 1 second.
 *
 * @sample highcharts/demo/live-data
 *         Live data with user set refresh rate
 *
 * @default   1
 * @type      {number}
 * @apioption data.dataRefreshRate
 */

/**
 * Enables automatic refetching of remote datasets every _n_ seconds (defined by
 * setting [data.dataRefreshRate](data.dataRefreshRate)).
 *
 * Only works when either [data.csvURL](data.csvURL),
 * [data.rowsURL](data.rowsURL), [data.columnsURL](data.columnsURL), or
 * [data.googleSpreadsheetKey](data.googleSpreadsheetKey).
 *
 * @sample highcharts/demo/live-data
 *         Live data
 * @sample highcharts/demo/livedata-columns
 *         Categorized bar chart with CSV and live polling
 *
 * @type      {boolean}
 * @default   false
 * @apioption data.enablePolling
 */

(''); // Keeps doclets above in JS file
