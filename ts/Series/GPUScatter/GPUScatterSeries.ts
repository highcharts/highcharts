/* *
 *
 *  (c) 2026 Highsoft AS
 *
 *  A scatter series drawn on the GPU.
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
import type LineSeriesOptions from '../Line/LineSeriesOptions';

import GPULinePoint from '../GPULine/GPULinePoint.js';
import GPULineRenderer from
    '../../Extensions/GPUSeries/GPULineRenderer.js';
import GPUScatterSeriesDefaults from './GPUScatterSeriesDefaults.js';
import GPUSeries from '../GPUSeries/GPUSeries.js';
import LineSeries from '../Line/LineSeries.js';
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import { merge } from '../../Shared/Utilities.js';

/* *
 *
 *  Class
 *
 * */

/**
 * Markers without a graph between them.
 *
 * Everything but that absence is inherited: the buffer, the extremes,
 * the hit test and the points materialised on demand all come from
 * `GPUSeries`, and the marks from the renderer the line series uses.
 * `stateLineWidth` answers zero here, which is what leaves the graph
 * out.
 *
 * @internal
 */
class GPUScatterSeries extends GPUSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    public static override defaultOptions: LineSeriesOptions =
        merge(LineSeries.defaultOptions, GPUScatterSeriesDefaults);

    /* *
     *
     *  Properties
     *
     * */

    public override gpu?: GPULineRenderer;

    public override options!: GPUScatterSeriesOptions;

    /* *
     *
     *  Functions
     *
     * */

    /** @internal */
    protected override createRenderer(): GPULineRenderer {
        return new GPULineRenderer(this);
    }

    /**
     * A scatter is its markers, so they are drawn at any density rather
     * than appearing once the points are far enough apart.
     * @internal
     */
    public override hasMarkers(): boolean {
        return this.options.marker?.enabled !== false;
    }

}

/* *
 *
 *  Class Prototype
 *
 * */

interface GPUScatterSeries {
    noSharedTooltip: boolean;
    pointClass: typeof GPULinePoint;
}

GPUScatterSeries.prototype.pointClass = GPULinePoint;

// A shared tooltip gathers one point per series by x, which would undo
// the plane distance `findNearestPointBy` asks for here.
GPUScatterSeries.prototype.noSharedTooltip = true;

/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Series/SeriesType' {
    interface SeriesTypeRegistry {
        gpuscatter: typeof GPUScatterSeries;
    }
}

SeriesRegistry.registerSeriesType('gpuscatter', GPUScatterSeries);

/* *
 *
 *  Default Export
 *
 * */

export default GPUScatterSeries;
