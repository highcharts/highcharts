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

import type Line3DSeriesOptions from '../Line3D/Line3DSeriesOptions';
import type Point from '../../Core/Series/Point';
import type SVGPath from '../../Core/Renderer/SVG/SVGPath';

import Line3DSeries from '../Line3D/Line3DSeries.js';
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import { isNumber, merge } from '../../Shared/Utilities.js';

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
class Spline3DSeries extends Line3DSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    // An own copy, so plotOptions.spline3d and plotOptions.line3d are separate
    // objects and setting one doesn't change the other.
    /** @internal */
    public static defaultOptions: Line3DSeriesOptions = merge(
        Line3DSeries.defaultOptions
    );

    /* *
     *
     *  Functions
     *
     * */

    /**
     * The curve from the previous point to this one, a Catmull-Rom spline on
     * the projected positions. The spline series assumes x grows from point
     * to point, which a 3D path doesn't: the tangent here follows the path
     * in any direction, so a line that turns back on itself stays smooth.
     * Without a valid neighbour (the ends of the line, or a gap) the curve
     * ends straight towards the next point.
     *
     * The line series calls this for each point after the first of a run.
     *
     * @internal
     */
    public getPointSpline(
        points: Array<Point>,
        point: Point,
        i: number
    ): SVGPath.CurveTo {
        const isValid = (p?: Point): p is Point => (
                !!p &&
                !p.isNull &&
                isNumber(p.plotX) &&
                isNumber(p.plotY)
            ),
            p1 = points[i - 1],
            p0 = isValid(points[i - 2]) ? points[i - 2] : p1,
            p3 = isValid(points[i + 1]) ? points[i + 1] : point,
            x0 = p0.plotX || 0,
            y0 = p0.plotY || 0,
            x1 = p1.plotX || 0,
            y1 = p1.plotY || 0,
            x2 = point.plotX || 0,
            y2 = point.plotY || 0,
            x3 = p3.plotX || 0,
            y3 = p3.plotY || 0;

        return [
            'C',
            x1 + (x2 - x0) / 6,
            y1 + (y2 - y0) / 6,
            x2 - (x3 - x1) / 6,
            y2 - (y3 - y1) / 6,
            x2,
            y2
        ];
    }

}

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
