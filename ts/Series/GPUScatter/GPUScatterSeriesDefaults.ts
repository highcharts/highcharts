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

import type GPUScatterSeriesOptions from './GPUScatterSeriesOptions';

/* *
 *
 *  API Options
 *
 * */

/**
 * A scatter series rendered on the GPU through WebGPU. The time a redraw
 * takes does not grow with the number of points.
 *
 * There is no SVG fallback: where WebGPU is unavailable the series draws
 * nothing and reports why in the console.
 *
 * Data is supplied through `dataTable`, as typed-array columns, and the
 * x column has to be sorted. It requires linear axes and no data
 * grouping. Styled mode is not supported.
 *
 * @sample highcharts/gpu-series/scatter/
 *         A million markers
 *
 * @extends      plotOptions.series
 * @since        next
 * @product      highcharts
 * @requires     modules/gpu-series
 * @exclude      boostThreshold, clip, connectNulls, cumulative,
 *               dashStyle, data, dataGrouping, keys, lineWidth, linecap,
 *               pointInterval, pointIntervalUnit, pointStart,
 *               relativeXValue, stacking, step, turboThreshold, zoneAxis
 * @optionparent plotOptions.gpuscatter
 */
const GPUScatterSeriesDefaults: GPUScatterSeriesOptions = {

    /**
     * Markers carry the series on a scatter, so they are drawn whatever
     * the density of the data.
     *
     * @since   next
     * @product highcharts
     */
    marker: {
        enabled: true,
        radius: 3
    },

    findNearestPointBy: 'xy',

    /**
     * What type of legend symbol to render for this series.
     *
     * @since   next
     * @product highcharts
     */
    legendSymbol: 'lineMarker'

};

/**
 * A `gpuscatter` series. If the [type](#series.gpuscatter.type) option
 * is not specified, it is inherited from [chart.type](#chart.type).
 *
 * @extends   series,plotOptions.gpuscatter
 * @since     next
 * @product   highcharts
 * @requires  modules/gpu-series
 * @exclude   boostThreshold, clip, connectNulls, cumulative, dashStyle,
 *            data, dataGrouping, keys, lineWidth, linecap, pointInterval,
 *            pointIntervalUnit, pointStart, relativeXValue, stacking,
 *            step, turboThreshold, zoneAxis
 * @apioption series.gpuscatter
 */

''; // Keeps the doclets above in the transpiled file

/* *
 *
 *  Default Export
 *
 * */

export default GPUScatterSeriesDefaults;
