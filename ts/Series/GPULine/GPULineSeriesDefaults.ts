/* *
 *
 *  (c) 2026 Highsoft AS
 *
 *  GPU series - WebGPU-rendered series types
 *
 *  License: highcharts.com/license
 *
 * */

'use strict';

/* *
 *
 *  Imports
 *
 * */

import type GPULineSeriesOptions from './GPULineSeriesOptions';

/* *
 *
 *  API Options
 *
 * */

/**
 * A line series rendered on the GPU through WebGPU. The time a redraw
 * takes does not grow with the number of points.
 *
 * There is no SVG fallback: where WebGPU is unavailable the series
 * draws nothing and reports why in the console.
 *
 * It requires linear axes and no data grouping, and where the x axis is
 * ordinal, it has to be the only series on that axis. Styled mode is
 * not supported.
 *
 * @sample highcharts/gpu-series/line/
 *         A million points, with the options the series supports
 * @sample highcharts/gpu-series/line-shared-tooltip/
 *         A shared tooltip over three GPU series
 *
 * @extends      plotOptions.series
 * @since        next
 * @product      highcharts
 * @requires     modules/gpu-series
 * @exclude      boostThreshold, clip, cumulative, dataGrouping, linecap,
 *               stacking, zoneAxis
 * @optionparent plotOptions.gpuline
 */
const GPULineSeriesDefaults: GPULineSeriesOptions = {

    /**
     * Draw the graph one device pixel wide, which renders faster on a
     * very dense series.
     *
     * `lineWidth` then has no effect, the line appears thinner on a
     * high-density display, and segments meet without a join, which
     * shows as a notch at a sharp turn.
     *
     * @since   next
     * @product highcharts
     */
    hairline: false,

    /**
     * What type of legend symbol to render for this series.
     *
     * @since   next
     * @product highcharts
     */
    legendSymbol: 'lineMarker'

};

/**
 * The dash style of the graph. Every named style applies. A custom
 * pattern is given as comma-separated lengths, and needs an even number
 * of them, at most eight; anything else is drawn solid.
 *
 * @type      {Highcharts.DashStyleValue}
 * @since     next
 * @product   highcharts
 * @apioption plotOptions.gpuline.dashStyle
 */

/**
 * A `gpuline` series. If the [type](#series.gpuline.type) option is not
 * specified, it is inherited from [chart.type](#chart.type).
 *
 * @extends   series,plotOptions.gpuline
 * @since     next
 * @product   highcharts
 * @requires  modules/gpu-series
 * @exclude   boostThreshold, clip, cumulative, dataGrouping, linecap,
 *            stacking, zoneAxis
 * @apioption series.gpuline
 */

/**
 * An array of data points for the series. Supplying the columns as typed
 * arrays through `dataTable` is the fastest form.
 *
 * @basic
 * @type      {Array<number|Array<(number|string),(number|null)>|null|*>}
 * @extends   series.line.data
 * @since     next
 * @product   highcharts
 * @apioption series.gpuline.data
 */

''; // Keeps the doclets above in the transpiled file

/* *
 *
 *  Default Export
 *
 * */

export default GPULineSeriesDefaults;
