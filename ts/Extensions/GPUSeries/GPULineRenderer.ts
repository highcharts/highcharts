/* *
 *
 *  (c) 2026 Highsoft AS
 *
 *  GPU series: renderer for the gpuline series.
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

import type { AnimationOptions } from '../../Core/Animation/AnimationOptions';
import type { Uniforms } from './GPURenderer';
import type SVGElement from '../../Core/Renderer/SVG/SVGElement';
import type PointerEvent from '../../Core/PointerEvent';
import type GPUSeries from '../../Series/GPUSeries/GPUSeries';

import { animate } from '../../Core/Animation/AnimationUtilities.js';
import GPUContext from './GPUContext.js';
import GPURenderer, { UNIFORM_BYTES } from './GPURenderer.js';
import { BLOCK, BLOCK_SHIFT } from './Shaders/Prelude.js';
import GPUSurface from './GPUSurface.js';
import H from '../../Core/Globals.js';
const { win } = H;
import LineShader from './Shaders/LineShader.js';
import MarkerShader from './Shaders/MarkerShader.js';
import {
    SYMBOL_MITER,
    dashRuns,
    resolveColor,
    symbolIndex
} from './GPUUtilities.js';
import { defined, isNumber } from '../../Shared/Utilities.js';

/* *
 *
 *  Constants
 *
 * */


/* *
 *
 *  Functions
 *
 * */


/* *
 *
 *  Class
 *
 * */

/**
 * Series sub-object, as `axis.ordinal` and `axis.logarithmic` are. Reads
 * `dataTable`, the axes and the options; writes nothing back, so detaching
 * restores no state.
 *
 * @internal
 */
class GPULineRenderer extends GPURenderer {

    /* *
     *
     *  Constructor
     *
     * */

    public constructor(series: GPUSeries) {
        super(series);
        this.series = series;
    }

    /* *
     *
     *  Properties
     *
     * */

    public override series: GPUSeries;


    /** Stroke width drawn, while a state animates it. @internal */
    private width?: number;

    /**
     * Target of that animation. `animate` reads the start through
     * `attr` and writes each frame the same way, so this shape is all
     * it needs of an element.
     * @internal
     */
    private widthTween = {
        element: true,
        attr: (prop: string, value?: number): (number|void) => {
            if (!defined(value)) {
                return this.width;
            }
            this.width = value;
            this.draw();
        }
    };


    /** @internal */
    private pipeline?: GPURenderPipeline;

    /** @internal */
    private markerPipeline?: GPURenderPipeline;


    /** @internal */
    private arcCapacity = 0;

    /** @internal */
    private arcData = new Float32Array(0);

    /**
     * Scale the arcs were measured at. Panning leaves it alone, so only
     * a zoom pays for them again.
     * @internal
     */
    private arcScale: [number, number] = [NaN, NaN];

    /** @internal */
    private arcPeriod = NaN;


    /* *
     *
     *  Functions
     *
     * */

    /**
     * `max` composes overlapping coverage of one color without the fringes
     * adding up, but it mixes channels where two colors meet, so a zoned
     * series falls back to ordinary source-over blending.
     *
     * @internal
     */
    private static buildPipeline(
        device: GPUDevice,
        format: GPUTextureFormat,
        layout: GPUPipelineLayout,
        code: string,
        vertexEntry: string,
        fragmentEntry: string,
        topology: GPUPrimitiveTopology,
        zoned: boolean
    ): GPURenderPipeline {
        const module = device.createShaderModule({ code }),
            blendComponent: GPUBlendComponent = zoned ?
                { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } :
                { srcFactor: 'one', dstFactor: 'one', operation: 'max' };

        return device.createRenderPipeline({
            layout,
            vertex: { module, entryPoint: vertexEntry },
            fragment: {
                module,
                entryPoint: fragmentEntry,
                targets: [{
                    format,
                    blend: { color: blendComponent, alpha: blendComponent }
                }]
            },
            // Culling stays off: the strip winds both ways as the path turns.
            primitive: { topology }
        });
    }


    /**
     * Put the marker surface in place before the series renders.
     *
     * `Series.animate` reveals the marker group along with the graph
     * only when it already holds something, which it reads once, before
     * anything is drawn. A surface created later leaves the group with
     * the entrance clip applied and never advanced, so the markers stay
     * hidden until the animation ends.
     * @internal
     */
    public prepareMarkers(): void {
        const series = this.series;

        if (!GPUContext.ready || !series.hasMarkers()) {
            return;
        }

        series.markerGroup ||= series.plotGroup(
            'markerGroup',
            'markers',
            series.visible ? 'inherit' : 'hidden',
            series.options.zIndex,
            series.chart.seriesGroup
        );

        this.markerSurface ||= new GPUSurface(series, series.markerGroup);
    }


    /** @internal */
    private ensureResources(
        hairline: boolean,
        markers: boolean,
        zoned: boolean,
        dashed: boolean
    ): void {
        const suffix = zoned ? '-zoned' : '',
            // One entry stands in for a solid stroke, which reads none.
            arcBytes = Math.max(4, dashed ? this.count * 4 : 0);

        if (!this.arcBuffer || this.arcCapacity !== arcBytes) {
            this.arcBuffer?.destroy();
            this.arcBuffer = GPUContext.createStorageBuffer(arcBytes);
            this.arcCapacity = arcBytes;
            this.arcScale = [NaN, NaN];
            this.bindGroup = this.markerBindGroup = void 0;
        }

        // The pipelines share one bind group layout, so switching between
        // them leaves the bind group valid.
        this.pipeline = GPUContext.pipeline(
            (hairline ? 'gpu-hairline' : 'gpu-line') + suffix,
            (device, format, layout): GPURenderPipeline =>
                GPULineRenderer.buildPipeline(
                    device, format, layout, LineShader,
                    hairline ? 'vsHairline' : 'vsLine',
                    hairline ? 'fs' : 'fsLine',
                    hairline ? 'line-strip' : 'triangle-strip',
                    zoned
                )
        );

        if (markers) {
            this.markerPipeline = GPUContext.pipeline(
                'gpu-marker' + suffix,
                (device, format, layout): GPURenderPipeline =>
                    GPULineRenderer.buildPipeline(
                        device, format, layout, MarkerShader,
                        'vsMarker', 'fsMarker', 'triangle-strip', zoned
                    )
            );
        }

        this.uniformBuffer ||= GPUContext.createUniformBuffer(UNIFORM_BYTES);
        this.bindGroup ||= this.buildBindGroup(this.uniformBuffer);

        if (markers) {
            this.markerUniformBuffer ||=
                GPUContext.createUniformBuffer(UNIFORM_BYTES);
            this.markerBindGroup ||=
                this.buildBindGroup(this.markerUniformBuffer);
        }
    }


    /**
     * Distance along the drawn path to each point, in device pixels.
     * Measured on screen, so it is taken again whenever the mapping
     * changes, and a null restarts it the way a new subpath restarts
     * the pattern in SVG.
     *
     * @internal
     */
    private placeArcs(
        scaleX: number,
        scaleY: number,
        ordSlope: number,
        stepped: boolean,
        period: number
    ): void {
        if (
            this.arcScale[0] === scaleX &&
            this.arcScale[1] === scaleY &&
            this.arcPeriod === period &&
            this.arcData.length >= this.count
        ) {
            return;
        }
        this.arcScale = [scaleX, scaleY];
        this.arcPeriod = period;

        const series = this.series,
            xData = series.getColumn('x'),
            yData = series.getColumn('y'),
            length = Math.min(xData.length, yData.length),
            connect = !!series.options.connectNulls,
            // An ordinal axis spaces points by index, so every segment
            // reaches the same way along x.
            ordStep = Math.abs(ordSlope * scaleX),
            // A reciprocal, so the wrap below costs a multiply rather
            // than a division on every row.
            perPeriod = 1 / period;

        if (this.arcData.length < this.count) {
            this.arcData = new Float32Array(this.count);
        }

        const arcs = this.arcData;

        let at = 0,
            total = 0,
            prevX = 0,
            prevY = 0,
            open = false;

        for (let i = 0; i < length; i++) {
            const value = yData[i];

            if (!isNumber(value)) {
                if (connect) {
                    continue;
                }
                // The null breaks the strip, so the pattern starts over.
                arcs[at++] = 0;
                total = 0;
                open = false;
                continue;
            }

            const px = xData[i] * scaleX,
                py = value * scaleY;

            if (open) {
                const dx = ordSlope ? ordStep : Math.abs(px - prevX),
                    dy = Math.abs(py - prevY);

                total += stepped ? dx + dy : Math.sqrt(dx * dx + dy * dy);
            }

            // Only the place within the pattern matters, and the whole
            // length does not survive f32 on a long series.
            arcs[at++] = total - period * Math.floor(total * perPeriod);
            prevX = px;
            prevY = py;
            open = true;
        }

        GPUContext.device!.queue.writeBuffer(
            this.arcBuffer!, 0, arcs.subarray(0, at)
        );
    }

    /**
     * Carry the stroke to the width the new state asks for, as the core
     * carries the one on `series.graph`.
     * @internal
     */
    public animateWidth(
        from: number,
        animation: AnimationOptions
    ): void {
        this.width = from;

        animate(
            this.widthTween as unknown as SVGElement,
            { width: this.series.stateLineWidth() },
            {
                ...animation,
                complete: (): void => {
                    // A tween the next one cancels never draws its last
                    // frame, and one of no length draws none at all, so
                    // the settled width only reaches the canvas here.
                    this.width = void 0;
                    this.draw();
                }
            }
        );
    }

    /**
     * Draw the series.
     * @internal
     */
    public draw(): void {
        // A single point still carries a marker. The line primitives need
        // two vertices and draw nothing below that on their own.
        if (!GPUContext.ready || !this.buffer || !this.count) {
            return;
        }

        const series = this.series,
            options = series.options,
            lineWidth = this.width ?? series.stateLineWidth(),
            hairline = series.isHairline(),
            markers = series.hasMarkers(),
            marker = options.marker || {},
            // The outline straddles the edge, so half of it counts, and
            // a mitered corner carries it further still.
            stroke = markers ? (marker.lineWidth ?? 0) : 0,
            symbol = Math.max(0, symbolIndex(series.symbol)),
            radius = marker.radius ?? 4,
            reach = radius +
                stroke / 2 * SYMBOL_MITER[symbol] + 1,
            // How far a shape may reach past the plot box: a marker
            // centerd on the edge, and nothing else.
            overflow = markers ? Math.ceil(reach) : 0;

        // Nothing to draw. A surface is still needed if one exists, so
        // that output from an earlier width is cleared.
        if (lineWidth <= 0 && !markers && !this.surface) {
            return;
        }

        this.surface ||= new GPUSurface(series, series.group!);
        this.surface.layout(overflow);

        // The core rotates the series group on an inverted chart but
        // leaves the marker group upright, so the two surfaces do not
        // share a space there.
        const swap = series.chart.inverted === true;

        // Markers leave the marker group empty again when they turn off,
        // which is what the core reads to detect a series without them.
        if (markers) {
            this.markerSurface ||= new GPUSurface(series, series.markerGroup!);
            this.markerSurface.layout(overflow, swap);
        } else if (this.markerSurface) {
            this.markerSurface.destroy();
            this.markerSurface = void 0;
        }

        const ratio = win.devicePixelRatio || 1,
            dash = dashRuns(options.dashStyle).map(
                // Scaled once from the plain width: the core sets the
                // pattern there and a state only widens the stroke.
                (run): number => run * (options.lineWidth ?? 2) * ratio
            );

        this.ensureResources(
            hairline, markers, this.buildZones(), dash.length > 0
        );

        const { xAxis, yAxis } = series,
            xMin = xAxis.min as number,
            xMax = xAxis.max as number,
            yMin = yAxis.min as number,
            yMax = yAxis.max as number,
            spanX = xMax - xMin,
            spanY = yMax - yMin,
            pad = this.surface.pad,
            height = this.surface.height,
            step = series.stepMode();

        const originFrac = this.placeOrigins(xMin, yMin);

        // Both ends come from the axis, so a reversed one needs no case
        // of its own: it returns them the other way round and the scale
        // below comes out negative. `translate` is what the core uses
        // for `plotX` and `plotY`, the space a series group holds.
        const plotXLow = xAxis.translate(xMin, false, false, false, true),
            plotXHigh = xAxis.translate(xMax, false, false, false, true),
            plotYLow = yAxis.translate(yMin, false, true, false, true),
            plotYHigh = yAxis.translate(yMax, false, true, false, true),
            // Canvas rows run up from the bottom, group rows down from
            // the top.
            xLow = pad + plotXLow * ratio,
            xHigh = pad + plotXHigh * ratio,
            yLow = height - pad - plotYLow * ratio,
            yHigh = height - pad - plotYHigh * ratio,
            shared = {
                span: [spanX, spanY] as [number, number],
                halfWidth: lineWidth * ratio / 2,
                radius: radius * ratio,
                ...series.ordinalTerms(xMin),
                count: this.count,
                zoneCount: this.zoneCount,
                step,
                dash,
                dashPeriod: dash.reduce((sum, run): number => sum + run, 0),
                // Unset leaves the zone color in place, which the flags
                // below tell the shader.
                fillColor: resolveColor(
                    (marker.fillColor as string) || '#000000',
                    series.chart.container
                ),
                lineColor: resolveColor(
                    (marker.lineColor as string) || '#000000',
                    series.chart.container
                ),
                stroke: stroke * ratio,
                paint: (marker.fillColor ? 1 : 0) +
                    (marker.lineColor ? 2 : 0),
                symbol,
                reach: reach * ratio,
                originFrac
            },
            scaleX = (xHigh - xLow) / spanX,
            scaleY = (yHigh - yLow) / spanY;

        if (dash.length) {
            this.placeArcs(
                scaleX, scaleY, shared.ordSlope, step !== 0,
                shared.dashPeriod
            );
        }

        this.writeUniforms({
            ...shared,
            origin: [xLow, yLow],
            scale: [scaleX, scaleY],
            viewport: [this.surface.width, height],
            swap: 0
        }, this.uniformBuffer!);

        if (this.markerSurface) {
            this.writeMarkerUniforms(shared, swap);
        }

        const device = GPUContext.device!,
            encoder = device.createCommandEncoder(),
            pass = this.surface.beginPass(encoder);

        pass.setBindGroup(0, this.bindGroup!);

        if (lineWidth > 0) {
            const vertices = step === 0 || this.count < 2 ?
                this.count :
                this.count * (step === 2 ? 3 : 2) - (step === 2 ? 2 : 1);

            pass.setPipeline(this.pipeline!);
            pass.draw(hairline ? vertices : vertices * 4);
        }

        pass.end();

        if (this.markerSurface) {
            const markerPass = this.markerSurface.beginPass(encoder);

            markerPass.setBindGroup(0, this.markerBindGroup!);
            markerPass.setPipeline(this.markerPipeline!);
            markerPass.draw(4, this.count);
            markerPass.end();
        }

        device.queue.submit([encoder.finish()]);
    }

    /**
     * Uniforms for the marker surface. The core rotates the series group
     * on an inverted chart but leaves the marker group upright, so the
     * two do not share a space: an upright surface takes a marker where
     * `Point.pos` puts it, with both axes measured from their far end
     * and swapped.
     *
     * The axis translations are taken again rather than passed in, so
     * that the mapping reads in one place.
     *
     * @internal
     */
    private writeMarkerUniforms(
        shared: Omit<Uniforms, 'origin'|'scale'|'viewport'|'swap'>,
        swap: boolean
    ): void {
        const surface = this.markerSurface!,
            { xAxis, yAxis } = this.series,
            ratio = win.devicePixelRatio || 1,
            pad = surface.pad,
            height = surface.height,
            // Column coordinate from the axis that runs across the
            // canvas, row coordinate from the one that runs up it.
            along = swap ? yAxis : xAxis,
            across = swap ? xAxis : yAxis,
            // A swapped surface measures from the far end of each axis.
            columnAt = (value: number): number => {
                const plot = along.translate(
                    value, false, swap, false, true
                ) as number;

                return pad + (swap ? along.len - plot : plot) * ratio;
            },
            rowAt = (value: number): number => {
                const plot = across.translate(
                    value, false, !swap, false, true
                ) as number;

                return height - pad -
                    (swap ? across.len - plot : plot) * ratio;
            },
            columnLow = columnAt(along.min as number),
            columnHigh = columnAt(along.max as number),
            rowLow = rowAt(across.min as number),
            rowHigh = rowAt(across.max as number);

        this.writeUniforms({
            ...shared,
            origin: [columnLow, rowLow],
            scale: [
                (columnHigh - columnLow) /
                    ((along.max as number) - (along.min as number)),
                (rowHigh - rowLow) /
                    ((across.max as number) - (across.min as number))
            ],
            viewport: [surface.width, height],
            swap: swap ? 1 : 0
        }, this.markerUniformBuffer!);
    }


    /**
     * Nearest point in the plane, seeded by the nearest in x.
     *
     * Blocks of the min/max index carry an x interval and a y interval, so
     * the distance to the nearest corner of that rectangle bounds every
     * point inside it from below. A block beyond the bound is skipped
     * whole, and since x is sorted, the first block whose horizontal
     * distance alone exceeds the best ends the walk on that side.
     * @internal
     */
    protected override nearest(seed: number, e: PointerEvent): number {
        const series = this.series,
            { xAxis, yAxis } = series,
            xData = series.getColumn('x'),
            yData = series.getColumn('y'),
            last = xData.length - 1,
            inverted = series.chart.inverted,
            // The pointer in the terms `place` puts the points in, as
            // `Series.searchPoint` maps it.
            cx = inverted ?
                xAxis.len - e.chartY + xAxis.pos : e.chartX - xAxis.pos,
            cy = inverted ?
                yAxis.len - e.chartX + yAxis.pos : e.chartY - yAxis.pos,
            plotX = (value: number): number =>
                xAxis.translate(value, false, false, false, true),
            plotY = (value: number): number =>
                yAxis.translate(value, false, true, false, true);

        let best = seed,
            bestDist = Infinity;

        const scan = (b: number): void => {
            const to = Math.min(b * BLOCK + BLOCK - 1, last);

            for (let i = b * BLOCK; i <= to; i++) {
                const value = yData[i];

                if (isNumber(value)) {
                    const dx = plotX(xData[i]) - cx,
                        dy = plotY(value) - cy,
                        dist = Math.sqrt(dx * dx + dy * dy);

                    if (dist < bestDist) {
                        bestDist = dist;
                        best = i;
                    }
                }
            }
        };

        // Scans the block when it may hold something nearer, and reports
        // its horizontal distance, which only grows away from the seed.
        const visit = (b: number): number => {
            const to = Math.min(b * BLOCK + BLOCK - 1, last),
                left = plotX(xData[b * BLOCK]),
                right = plotX(xData[to]),
                dx = Math.max(
                    0, Math.min(left, right) - cx,
                    cx - Math.max(left, right)
                );

            if (dx >= bestDist) {
                return dx;
            }

            const low = this.blockMin[b],
                high = this.blockMax[b];

            // An empty block holds no y at all.
            if (low <= high) {
                const near = plotY(high),
                    far = plotY(low),
                    dy = Math.max(
                        0,
                        Math.min(near, far) - cy,
                        cy - Math.max(near, far)
                    );

                if (Math.sqrt(dx * dx + dy * dy) < bestDist) {
                    scan(b);
                }
            }

            return dx;
        };

        const seedBlock = seed >> BLOCK_SHIFT;

        scan(seedBlock);

        for (let b = seedBlock - 1; b >= 0; b--) {
            if (visit(b) >= bestDist) {
                break;
            }
        }

        for (let b = seedBlock + 1; b <= (last >> BLOCK_SHIFT); b++) {
            if (visit(b) >= bestDist) {
                break;
            }
        }

        return best;
    }


    /** @internal */
    public override destroy(): void {
        this.arcBuffer?.destroy();
        this.arcBuffer = void 0;

        super.destroy();
    }

    /** The arcs were measured from rows that are being replaced. */
    protected override invalidate(): void {
        this.arcScale = [NaN, NaN];
    }

}

/* *
 *
 *  Default Export
 *
 * */

/** @internal */
export default GPULineRenderer;
