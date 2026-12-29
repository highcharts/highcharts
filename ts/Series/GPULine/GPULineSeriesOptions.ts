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
 * Options of the GPU line series.
 *
 * @internal
 */
export interface GPULineSeriesOptions extends SeriesOptions {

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
    data?: undefined;
    dataGrouping?: undefined;
    keys?: undefined;
    linecap?: undefined;
    pointInterval?: undefined;
    pointIntervalUnit?: undefined;
    pointStart?: undefined;
    relativeXValue?: undefined;
    stacking?: undefined;
    turboThreshold?: undefined;
    zoneAxis?: undefined;
}

/* *
 *
 *  Default Export
 *
 * */

export default GPULineSeriesOptions;
