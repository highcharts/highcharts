/* *
 *
 *  (c) 2010-2026 Highsoft AS
 *  Author: Mustapha Mekhatria
 *
 *  Spline 3D series.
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

import Line3DSeries from '../Line3D/Line3DSeries.js';
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import SplineSeries from '../Spline/SplineSeries.js';
import { extend } from '../../Shared/Utilities.js';

/* *
 *
 *  Class
 *
 * */

/**
 * A smooth line series in a 3D chart.
 *
 * @class
 * @name Highcharts.seriesTypes.spline3d
 *
 * @augments Highcharts.seriesTypes.line3d
 */
class Spline3DSeries extends Line3DSeries {}

/* *
 *
 *  Class Prototype
 *
 * */

interface Spline3DSeries {
    /** @internal */
    getPointSpline: SplineSeries['getPointSpline'];
}

extend(Spline3DSeries.prototype, {

    // Reuse the curve of the spline series. The line series calls
    // getPointSpline for each point when the series has it.
    getPointSpline: SplineSeries.prototype.getPointSpline

});

/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Series/SeriesType' {
    interface SeriesTypeRegistry {
        spline3d: typeof Spline3DSeries;
    }
}

SeriesRegistry.registerSeriesType('spline3d', Spline3DSeries);

/* *
 *
 *  Default Export
 *
 * */

export default Spline3DSeries;
