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
 * A line series drawn entirely on the GPU. It keeps no graph path, no
 * marker elements and no point objects, so the cost of a redraw stops
 * following the number of points.
 *
 * The series has no SVG renderer behind it. Where WebGPU is unavailable
 * it draws nothing and says so in the console.
 *
 * It reads the raw data columns, which asks three things of the chart
 * around it: linear axes, an ordinal axis it does not share with another
 * series, and no data grouping. Styled mode is not supported, since the
 * series resolves its colors rather than naming a class.
 *
 * @sample highcharts/gpu-series/line/
 *         A million points, with the options the series supports
 * @sample highcharts/gpu-series/line-shared-tooltip/
 *         A shared tooltip over three GPU series
 *
 * @extends      plotOptions.line
 * @since        next
 * @product      highcharts
 * @requires     modules/gpu-series
 * @exclude      boostThreshold, clip, cumulative, dataGrouping, linecap,
 *               stacking, zoneAxis
 * @optionparent plotOptions.gpuline
 */
const GPULineSeriesDefaults: GPULineSeriesOptions = {

    // Nothing differs from the line series defaults. The doclet above is
    // what this file exists for.

};

/**
 * The dash style of the graph. The series draws every pattern the core
 * names. A hand-written one is drawn only when it has an even number of
 * runs, at most eight, since the pattern travels to the shader in a
 * fixed-size uniform; anything else is drawn solid.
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
 * An array of data points for the series. Typed arrays passed through
 * `dataTable` are copied straight into GPU memory, so they are the
 * cheapest form to supply.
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
