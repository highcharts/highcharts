/* *
 *
 *  (c) 2010-2026 Highsoft AS
 *  Author: Mustapha Mekhatria
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *
 * */

/* *
 *
 *  Imports
 *
 * */

import type Scatter3DSeriesOptions from '../Scatter3D/Scatter3DSeriesOptions';
import type { SeriesStatesOptions } from '../../Core/Series/SeriesOptions';

/* *
 *
 *  Declarations
 *
 * */

/**
 * A 3D line series draws a line through points given by x, y and z
 * coordinates.
 *
 * A `line3d` series. If the [type](#series.line3d.type) option is not
 * specified, it is inherited from [chart.type](#chart.type).
 *
 * @sample {highcharts} highcharts/demo/3d-spline
 *         3D spline chart
 *
 * @extends plotOptions.scatter3d
 *
 * @extends series,plotOptions.line3d
 *
 * @product highcharts
 *
 * @requires highcharts-3d
 */
export interface Line3DSeriesOptions extends Scatter3DSeriesOptions {
    states?: SeriesStatesOptions<Line3DSeriesOptions>;
}

/* *
 *
 *  Default Export
 *
 * */

export default Line3DSeriesOptions;
