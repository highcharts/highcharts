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

import type DataExtremesObject from '../../Core/Series/DataExtremesObject';
import type GPULineSeriesOptions from './GPULineSeriesOptions';
import type LineSeriesOptions from '../Line/LineSeriesOptions';
import type Point from '../../Core/Series/Point';
import type PointerEvent from '../../Core/PointerEvent';
import type { StatesOptionsKey } from '../../Core/Series/StatesOptions';
import type { TypedArray } from '../../Shared/Types';

import { animObject } from '../../Core/Animation/AnimationUtilities.js';
import GPUContext from '../../Extensions/GPUSeries/GPUContext.js';
import GPULinePoint from './GPULinePoint.js';
import GPULineSeriesDefaults from './GPULineSeriesDefaults.js';
import GPULineRenderer from
    '../../Extensions/GPUSeries/GPULineRenderer.js';
import LineSeries from '../Line/LineSeries.js';
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import { fireEvent, isNumber, merge } from '../../Shared/Utilities.js';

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
class GPULineSeries extends LineSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    // Merged into a copy, so that `plotOptions.gpuline` is not the object
    // the line series defaults are read from.
    public static override defaultOptions: LineSeriesOptions =
        merge(LineSeries.defaultOptions, GPULineSeriesDefaults);

    /* *
     *
     *  Properties
     *
     * */

    /** GPU draw strategy, absent only until the device arrives. */
    public gpu?: GPULineRenderer;

    public override options!: GPULineSeriesOptions;

    /**
     * Set while the series waits for the device, so that at most one
     * waiter is registered per series.
     * @internal
     */
    private awaitingDevice?: boolean;

    /* *
     *
     *  Functions
     *
     * */

    /**
     * Whether markers are drawn, by the rule `Series.drawPoints` keeps as
     * an option default rather than a resolved value.
     *
     * @internal
     */
    public hasMarkers(): boolean {
        const marker = this.options.marker || {},
            xAxis = this.xAxis;

        return marker.enabled ??
            ((!xAxis || xAxis.isRadial) ? true : null) ??
            // `radius` carries the series default, as it does in the core.
            ((this.closestPointRangePx ?? -Infinity) >=
                (marker.enabledThreshold ?? 2) * (marker.radius as number));
    }

    /**
     * Step mode, encoded as `Series.getGraphPath` encodes it.
     *
     * @internal
     */
    public stepMode(): number {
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
    public stateLineWidth(): number {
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

    /**
     * An ordinal axis places a value at `slope * index + offset`, and for
     * a series that fills the table alone the index is its row. Cropping
     * only shifts where the rows start, so it folds into the offset.
     *
     * Reported as offsets above the lower end of the domain, like every
     * other coordinate the shader sees. A zero slope means a plain axis.
     *
     * @internal
     */
    public ordinalTerms(
        xMin: number
    ): { ordSlope: number, ordOffset: number } {
        const ordinal = this.xAxis?.ordinal;

        if (!ordinal?.positions || !isNumber(ordinal.slope)) {
            return { ordSlope: 0, ordOffset: 0 };
        }

        const slope = ordinal.slope,
            start = this.cropped ? (this.cropStart || 0) : 0;

        return {
            ordSlope: slope,
            ordOffset: (ordinal.offset || 0) - xMin - slope * start
        };
    }

    /**
     * Whether the reduced `getExtremes` contract applies. Series needing
     * `activeYData`, a custom y source, extremes from all data or
     * non-default y keys fall through to the core implementation.
     *
     * @internal
     */
    private canServeExtremes(): boolean {
        return !this.getExtremesFromAll &&
            !this.options.getExtremesFromAll &&
            !this.stackedYData &&
            !this.keysAffectYAxis &&
            !this.pointArrayMap;
    }

    /** Runs ahead of generatePoints(), so no Point objects are created. */
    public override translate(): void {
        const xAxis = this.xAxis;

        // The core fills this in the point walk that this path skips.
        if (xAxis && !xAxis.logarithmic) {
            this.closestPointRangePx =
                (this.closestPointRange ?? 0) * xAxis.transA;
        }

        this.points = [];

        if (GPUContext.ready) {
            if (!this.gpu) {
                this.gpu = new GPULineRenderer(this);
            }
            this.gpu.buildBuffer();
            return;
        }

        if (this.awaitingDevice) {
            return;
        }

        this.awaitingDevice = true;

        // `redraw()` alone does not call `translate()`, so the dirty flag
        // is what brings the series back here once the device arrives.
        GPUContext.whenReady((): void => {
            this.awaitingDevice = false;

            // `chart.index` is cleared when the chart is destroyed.
            if (this.chart && typeof this.chart.index !== 'undefined') {
                this.isDirty = true;
                this.chart.redraw(false);
            }
        });
    }

    /** The graph is a canvas draw, so there is no `d` attribute to build. */
    public override drawGraph(): void {
    }

    /** Markers are drawn from the same buffer as the graph. */
    public override drawPoints(): void {
    }

    /**
     * Labels the points the strategy keeps for them, since `series.points`
     * is empty by design. The core takes an explicit list, so nothing else
     * has to change.
     */
    public override drawDataLabels(points?: Array<Point>): void {
        if (this.gpu && !points && this.hasDataLabels?.()) {
            super.drawDataLabels(this.gpu.labelPoints());
            return;
        }
        super.drawDataLabels(points);
    }

    /**
     * The entrance animation settles how it treats the markers the moment
     * it starts, so it waits for the draw it belongs to.
     */
    public override animate(init?: boolean): void {
        if (this.gpu) {
            super.animate(init);
        }
    }

    /** Draws on the GPU on top of the groups the core renders. */
    public override render(): void {
        this.gpu?.prepareMarkers();
        super.render();
        this.gpu?.draw();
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

    /** Runs ahead of the lazy buildKDTree(), so no k-d tree is created. */
    public override searchPoint(
        e: PointerEvent,
        compareX?: boolean
    ): (Point|undefined) {
        // Chart coordinates: `toValue` subtracts the axis position, and
        // `axis.pos` differs from `chart.plotLeft` with panes.
        return this.gpu?.hitAt(e, compareX);
    }

    /** Answered from the block index instead of a scan of every row. */
    public override getExtremes(
        yData?: (
            Array<(number|null)>|
            Array<Array<(number|null)>>|
            TypedArray
        ),
        forceExtremesFromAll?: boolean
    ): DataExtremesObject {
        if (
            !this.gpu ||
            yData ||
            forceExtremesFromAll ||
            !this.canServeExtremes()
        ) {
            return super.getExtremes(yData, forceExtremesFromAll);
        }

        const dataExtremes = this.gpu.extremes();

        fireEvent(this, 'afterGetExtremes', { dataExtremes });

        return dataExtremes;
    }

    public override destroy(keepEventsForUpdate?: boolean): void {
        this.gpu?.destroy();
        this.gpu = void 0;

        super.destroy(keepEventsForUpdate);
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
