/* *
 *
 *  (c) 2010-2026 Highsoft AS
 *  Author: Mustapha Mekhatria
 *
 *  Line 3D series.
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

import type Line3DSeriesOptions from './Line3DSeriesOptions';

/* *
 *
 *  API Options
 *
 * */

/**
 * A 3D line series draws a line through points given by x, y and z
 * coordinates. The line rotates with the chart.
 *
 * @sample {highcharts} highcharts/demo/3d-spline
 *         3D spline chart
 *
 * @extends      plotOptions.scatter3d
 * @since        next
 * @product      highcharts
 * @requires     highcharts-3d
 * @optionparent plotOptions.line3d
 */
const Line3DSeriesDefaults: Line3DSeriesOptions = {

    /**
     * The width of the line connecting the data points.
     */
    lineWidth: 2,

    marker: {
        enabled: false
    },

    stickyTracking: true,

    states: {
        hover: {
            lineWidthPlus: 1
        }
    }

};

/**
 * A `line3d` series. If the [type](#series.line3d.type) option is not
 * specified, it is inherited from [chart.type](#chart.type).
 *
 * @extends   series,plotOptions.line3d
 * @since     next
 * @product   highcharts
 * @requires  highcharts-3d
 * @apioption series.line3d
 */

/**
 * An array of data points for the series, given as `[x, y, z]` arrays or as
 * objects with `x`, `y` and `z` values.
 *
 * @type      {Array<Array<number>|*>}
 * @extends   series.scatter3d.data
 * @product   highcharts
 * @apioption series.line3d.data
 */

/**
 * A smooth 3D line series. Like `line3d`, but the line is drawn as a curve,
 * in the same way as the `spline` series.
 *
 * @sample {highcharts} highcharts/demo/3d-spline
 *         3D spline chart
 *
 * @extends   plotOptions.line3d
 * @since     next
 * @product   highcharts
 * @requires  highcharts-3d
 * @apioption plotOptions.spline3d
 */

/**
 * A `spline3d` series. If the [type](#series.spline3d.type) option is not
 * specified, it is inherited from [chart.type](#chart.type).
 *
 * @extends   series,plotOptions.spline3d
 * @since     next
 * @product   highcharts
 * @requires  highcharts-3d
 * @apioption series.spline3d
 */

/**
 * An array of data points for the series, given as `[x, y, z]` arrays or as
 * objects with `x`, `y` and `z` values.
 *
 * @type      {Array<Array<number>|*>}
 * @extends   series.line3d.data
 * @product   highcharts
 * @apioption series.spline3d.data
 */

''; // Keeps doclets above

/* *
 *
 *  Default Export
 *
 * */

export default Line3DSeriesDefaults;
