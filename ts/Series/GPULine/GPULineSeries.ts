/* *
 *
 *  (c) 2026 Highsoft AS
 *
 *  GPU series: a line series drawn on the GPU, with no SVG graph path, no
 *  marker elements and no Point objects behind them.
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

import type GPULineSeriesOptions from './GPULineSeriesOptions';
import type { StatesOptionsKey } from '../../Core/Series/StatesOptions';

import { animObject } from '../../Core/Animation/AnimationUtilities.js';
import GPULinePoint from './GPULinePoint.js';
import GPULineSeriesDefaults from './GPULineSeriesDefaults.js';
import GPULineRenderer from
    '../../Extensions/GPUSeries/GPULineRenderer.js';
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
 * GPU line series type. Always drawn on the GPU; there is no threshold
 * and no renderer to switch to.
 *
 * @internal
 */
class GPULineSeries extends GPUSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    // The line series is not in this chain: it contributes `legendSymbol`
    // and two graph-path methods this type never calls, so the defaults
    // are merged from `Series` and the one option carried over.
    public static override defaultOptions: GPULineSeriesOptions =
        merge(LineSeries.defaultOptions, GPULineSeriesDefaults);

    /* *
     *
     *  Properties
     *
     * */

    public override gpu?: GPULineRenderer;

    /** @internal */
    public override isHairline(): boolean {
        return this.options.hairline === true;
    }

    /** @internal */
    protected override createRenderer(): GPULineRenderer {
        return new GPULineRenderer(this);
    }

    public override options!: GPULineSeriesOptions;


    /* *
     *
     *  Functions
     *
     * */


    /**
     * Step mode, encoded as `Series.getGraphPath` encodes it.
     *
     * @internal
     */
    public override stepMode(): number {
        return Math.max(0, [
            void 0,
            'right',
            'center',
            'left'
        ].indexOf(this.options.step));
    }

    /**
     * Stroke width in the state the series currently holds, as
     * `Series.setState` derives it for the graph element.
     *
     * @internal
     */
    public override stateLineWidth(): number {
        const options = this.options,
            width = options.lineWidth ?? 2,
            state = this.chart.styledMode ? '' : this.state;

        if (!state) {
            return width;
        }

        const stateOptions = options.states?.[state];

        return stateOptions?.lineWidth ??
            width + (stateOptions?.lineWidthPlus || 0);
    }


    /** The width the core derives lands on `series.graph`, which is absent. */
    public override setState(
        state?: StatesOptionsKey,
        inherit?: boolean
    ): void {
        // Taken before the call, which assigns the new state.
        const was = this.state,
            from = this.stateLineWidth();

        super.setState(state, inherit);

        if (this.gpu && this.state !== was) {
            this.gpu.animateWidth(from, animObject(
                this.options.states?.[this.state || 'normal']?.animation ??
                    this.chart.options.chart.animation
            ));
        }
    }


}

/* *
 *
 *  Class Prototype
 *
 * */

interface GPULineSeries {
    pointClass: typeof GPULinePoint;
}

GPULineSeries.prototype.pointClass = GPULinePoint;

/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Series/SeriesType' {
    interface SeriesTypeRegistry {
        gpuline: typeof GPULineSeries;
    }
}

SeriesRegistry.registerSeriesType('gpuline', GPULineSeries);

/* *
 *
 *  Default Export
 *
 * */

export default GPULineSeries;
