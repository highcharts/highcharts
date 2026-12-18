/* *
 *
 *  (c) 2026 Highsoft AS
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

import type GPULineSeries from './GPULineSeries';
import type { StatesOptionsKey } from '../../Core/Series/StatesOptions';

import { animObject } from '../../Core/Animation/AnimationUtilities.js';
import Point from '../../Core/Series/Point.js';

/* *
 *
 *  Class
 *
 * */

/** @internal */
class GPULinePoint extends Point {

    /* *
     *
     *  Properties
     *
     * */

    public override series!: GPULineSeries;

    /* *
     *
     *  Functions
     *
     * */

    /**
     * The shared state marker is shown at the hover size and hidden again,
     * since only a point with its own marker takes the branch that eases
     * between them.
     *
     * @internal
     */
    public override setState(
        state?: StatesOptionsKey,
        move?: boolean
    ): void {
        // `setState` leaves the state alone where it declines.
        const was = this.state;

        super.setState(state, move);

        const series = this.series,
            graphic = series.stateMarkerGraphic;

        // `move` is a tooltip following a hover the core animates itself.
        // With markers hidden SVG pops the same way.
        if (
            !series.gpu ||
            this.state === was ||
            move ||
            !graphic ||
            !series.hasMarkers()
        ) {
            return;
        }

        const chartAnimation = series.chart.options.chart.animation,
            // The core eases the shape and the paint on separate settings:
            // the marker state carries one, the series state the other.
            shape = chartAnimation ??
                series.options.marker?.states?.[state || 'normal']
                    ?.animation,
            paint = chartAnimation ??
                series.options.states?.[state || 'normal']?.animation;

        if (state) {
            graphic.attr(series.markerAttribs(this));
            graphic.attr(series.pointAttribs(this));
            graphic.animate(series.markerAttribs(this, state), shape);
            graphic.animate(series.pointAttribs(this, state), paint);
            return;
        }

        // Hidden by the call above, where SVG eases both back on the marker
        // the point carries. The one on the canvas is already there, so
        // hiding at the end leaves nothing to see.
        graphic.show();
        graphic.animate(series.pointAttribs(this), paint);
        graphic.animate(series.markerAttribs(this), {
            ...animObject(shape),
            complete: (): void => {
                graphic.hide();
            }
        });
    }

}

/* *
 *
 *  Default Export
 *
 * */

export default GPULinePoint;
