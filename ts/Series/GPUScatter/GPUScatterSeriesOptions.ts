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

import type {
    GPULineSeriesMarkerOptions,
    GPULineSeriesOptions
} from '../GPULine/GPULineSeriesOptions';

/* *
 *
 *  Declarations
 *
 * */

/**
 * Options of the GPU scatter series. It draws the markers of the GPU
 * line series without the graph between them, so it takes the same
 * options minus the ones that describe a stroke.
 *
 * @internal
 */
export interface GPUScatterSeriesOptions extends GPULineSeriesOptions {

    marker?: GPULineSeriesMarkerOptions;

    /* *
     *
     *  Excluded
     *
     * */

    connectNulls?: undefined;
    dashStyle?: undefined;
    hairline?: undefined;
    lineWidth?: undefined;
    step?: undefined;
}

/* *
 *
 *  Default Export
 *
 * */

export default GPUScatterSeriesOptions;
