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
 * Data is supplied through `dataTable`, as typed-array columns. It
 * requires linear axes and no data grouping, and where the x axis is
 * ordinal, it has to be the only series on that axis. Styled mode is
 * not supported.
 *
 * @sample highcharts/gpu-series/line/
 *         A million points, with the options the series supports
 * @sample highcharts/gpu-series/single-comparison/
 *         One chart, beside the SVG and boost renderers
 * @sample highcharts/gpu-series/multi-comparison/
 *         A hundred charts, beside the SVG and boost renderers
 * @sample highcharts/gpu-series/extremes/
 *         Ten million points
 * @sample highcharts/gpu-series/update/
 *         Appending to half a million points
 * @sample highcharts/gpu-series/line-shared-tooltip/
 *         A shared tooltip over three GPU series
 *
 * @extends      plotOptions.series
 * @since        next
 * @product      highcharts
 * @requires     modules/gpu-series
 * @exclude      boostThreshold, clip, cumulative, data, dataGrouping,
 *               keys, linecap, pointInterval, pointIntervalUnit,
 *               pointStart, relativeXValue, stacking, turboThreshold,
 *               zoneAxis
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
 * @exclude   boostThreshold, clip, cumulative, data, dataGrouping, keys,
 *            linecap, pointInterval, pointIntervalUnit, pointStart,
 *            relativeXValue, stacking, turboThreshold, zoneAxis
 * @apioption series.gpuline
 */

''; // Keeps the doclets above in the transpiled file

/* *
 *
 *  Default Export
 *
 * */

export default GPULineSeriesDefaults;
