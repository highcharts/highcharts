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

import Line3DSeriesDefaults from './Line3DSeriesDefaults.js';
import Scatter3DSeries from '../Scatter3D/Scatter3DSeries.js';
import Series from '../../Core/Series/Series.js';
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import { extend, merge } from '../../Shared/Utilities.js';

/* *
 *
 *  Class
 *
 * */

/**
 * A line series in a 3D chart: a `scatter3d` series that draws a line through
 * its points.
 *
 * @class
 * @name Highcharts.seriesTypes.line3d
 *
 * @augments Highcharts.Series
 */
class Line3DSeries extends Scatter3DSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    /** @internal */
    public static defaultOptions: Line3DSeriesOptions = merge(
        Scatter3DSeries.defaultOptions,
        Line3DSeriesDefaults
    );

    /* *
     *
     *  Properties
     *
     * */

    public options!: Line3DSeriesOptions;

    /* *
     *
     *  Functions
     *
     * */

    /**
     * The k-d-tree used for hovering searches on `clientX`, which
     * `Series.translate()` sets from the flat `plotX` before the 3D projection
     * moves `plotX`. Copy the projected `plotX` back, so the tooltip picks the
     * point under the mouse in a rotated chart.
     *
     * @internal
     */
    public translate(): void {
        super.translate();

        for (const point of this.points) {
            point.clientX = point.plotX;
        }
    }

}

/* *
 *
 *  Class Prototype
 *
 * */

extend(Line3DSeries.prototype, {

    // Unlike scatter3d, use the k-d-tree, so the line can be hovered between
    // points. The tree uses clientX and plotY, the projected 3D positions (see
    // translate).
    directTouch: false,

    // Scatter tracks its markers only, and line3d hides them. Track the line
    // itself instead (the graph path drawn wider), so a line can be hovered
    // when stickyTracking is off.
    drawTracker: Series.prototype.drawTracker

});

/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Series/SeriesType' {
    interface SeriesTypeRegistry {
        line3d: typeof Line3DSeries;
    }
}

SeriesRegistry.registerSeriesType('line3d', Line3DSeries);

/* *
 *
 *  Default Export
 *
 * */

export default Line3DSeries;
