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

import type { SeriesOptions } from '../../Core/Series/SeriesOptions';
import type { PointMarkerOptions } from '../../Core/Series/PointOptions';
import type { SeriesZonesOptions } from '../../Core/Series/SeriesOptions';

/* *
 *
 *  Declarations
 *
 * */

/**
 * Marker options of the GPU line series.
 *
 * @internal
 */
export interface GPULineSeriesMarkerOptions extends PointMarkerOptions {

    /**
     * A predefined shape for the marker. One of `circle`, `diamond`,
     * `square`, `triangle` or `triangle-down`.
     *
     * @since   next
     * @product highcharts
     */
    symbol?: ('circle'|'diamond'|'square'|'triangle'|'triangle-down');

}

/**
 * Zone options of the GPU line series. A zone carries a color and the
 * value it reaches to, and nothing else.
 *
 * @internal
 */
export interface GPULineSeriesZonesOptions extends SeriesZonesOptions {
    // Nothing to add

    /* *
     *
     *  Excluded
     *
     * */

    dashStyle?: undefined;
    fillColor?: undefined;
}

/**
 * Options of the GPU line series. The series has no SVG renderer behind
 * it, so an option it cannot draw is excluded rather than guarded.
 *
 * @internal
 */
export interface GPULineSeriesOptions extends SeriesOptions {

    /**
     * Draw the graph one device pixel wide, ignoring `lineWidth` and
     * the joins between segments.
     *
     * @internal
     */
    hairline?: boolean;

    marker?: GPULineSeriesMarkerOptions;

    zones?: Array<GPULineSeriesZonesOptions>;

    /* *
     *
     *  Excluded
     *
     * */

    boostThreshold?: undefined;
    clip?: undefined;
    cumulative?: undefined;
    dataGrouping?: undefined;
    linecap?: undefined;
    stacking?: undefined;
    zoneAxis?: undefined;
}

/* *
 *
 *  Default Export
 *
 * */

export default GPULineSeriesOptions;
