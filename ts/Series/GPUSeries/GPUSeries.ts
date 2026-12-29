/* *
 *
 *  (c) 2026 Highsoft AS
 *
 *  Base of the series types rendered on the GPU.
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
import type GPURenderer from '../../Extensions/GPUSeries/GPURenderer';
import type Point from '../../Core/Series/Point';
import type PointerEvent from '../../Core/PointerEvent';
import type { TypedArray } from '../../Shared/Types';

import GPUContext from '../../Extensions/GPUSeries/GPUContext.js';
import Series from '../../Core/Series/Series.js';
import { fireEvent, isNumber } from '../../Shared/Utilities.js';

/* *
 *
 *  Class
 *
 * */

/**
 * What every GPU series does the same way: it keeps no point objects and
 * no SVG marks, builds its buffer from the data columns, and waits for
 * the device before drawing anything.
 *
 * A subclass supplies the renderer that knows which shape to draw.
 *
 * @internal
 */
abstract class GPUSeries extends Series {

    /* *
     *
     *  Properties
     *
     * */

    /** Draw strategy, absent only until the device arrives. @internal */
    public abstract gpu?: GPURenderer;

    /* *
     *
     *  Abstract
     *
     * */

    /**
     * Build the renderer this series draws with, which can only happen
     * once the device is ready.
     * @internal
     */
    protected abstract createRenderer(): GPURenderer;

    /* *
     *
     *  Functions
     *
     * */

    /**
     * Whether the graph is drawn one device pixel wide. Only a series
     * that draws a graph can answer yes.
     * @internal
     */
    public isHairline(): boolean {
        return false;
    }

    /**
     * Stroke width in the state the series currently holds. Zero where
     * the series draws no stroke at all, which is what a scatter does.
     * @internal
     */
    public stateLineWidth(): number {
        return 0;
    }

    /**
     * Step mode, encoded as `Series.getGraphPath` encodes it. There is
     * nothing to step between unless a series draws a graph.
     * @internal
     */
    public stepMode(): number {
        return 0;
    }

    /**
     * Set while the series waits for the device, so that at most one
     * waiter is registered per series.
     * @internal
     */
    protected awaitingDevice?: boolean;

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
    protected canServeExtremes(): boolean {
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
                this.gpu = this.createRenderer();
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
 *  Default Export
 *
 * */

/** @internal */
export default GPUSeries;
