/* *
 *
 *  (c) 2026 Highsoft AS
 *
 *  GPU series: the part of a renderer that does not depend on the shape
 *  a series draws.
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

import type Color from '../../Core/Color/Color';
import type DataExtremesObject from '../../Core/Series/DataExtremesObject';
import type Point from '../../Core/Series/Point';
import type PointerEvent from '../../Core/PointerEvent';
import type Series from '../../Core/Series/Series';

import dataShader from './Shaders/DataShader.js';
import GPUContext from './GPUContext.js';
import GPUSurface from './GPUSurface.js';
import { BLOCK, BLOCK_SHIFT } from './Shaders/Prelude.js';
import {
    DASH_SLOTS,
    passes,
    resolveColor,
    rowsBefore,
    splitPair
} from './GPUUtilities.js';
import { addEvent, isNumber, splat } from '../../Shared/Utilities.js';

/* *
 *
 *  Declarations
 *
 * */

/** @internal */
declare const GPUMapMode: {
    readonly READ: GPUFlagsConstant;
};

/**
 * Everything `struct U` of the shaders holds, under the names it gives
 * them. A field added there is a compile error here until supplied.
 *
 * @internal
 */
export interface Uniforms {
    origin: [number, number];
    scale: [number, number];
    span: [number, number];
    viewport: [number, number];
    halfWidth: number;
    radius: number;
    ordSlope: number;
    ordOffset: number;
    count: number;
    zoneCount: number;
    step: number;
    swap: number;
    dash: Array<number>;
    dashPeriod: number;
    fillColor: Color.RGBA;
    lineColor: Color.RGBA;
    stroke: number;
    paint: number;
    symbol: number;
    reach: number;
}

/* *
 *
 *  Constants
 *
 * */

/**
 * A hundred and fifty-two bytes of content, rounded up because a struct
 * in the uniform address space takes an alignment of 16.
 */
export const UNIFORM_BYTES = 160;

/** Bytes per zone: a vec4f color and a value, at vec4f alignment. */
const ZONE_BYTES = 32;

/** Bytes per block origin: its distance from the domain minimum. */
const ORIGIN_BYTES = 8;

/* *
 *
 *  Class
 *
 * */

/**
 * Reads the data columns, the axes and the options of a series, and
 * writes nothing back, so detaching one restores no state.
 *
 * What lives here is everything a GPU series needs whatever it draws:
 * the vertex buffer and its block index, the zone and uniform buffers,
 * the data extremes, and the points materialised on demand for a hit
 * test, a tooltip or a data label. Drawing itself belongs to a subclass.
 *
 * @internal
 */
abstract class GPURenderer {

    /* *
     *
     *  Static Properties
     *
     * */

    /**
     * Whether the data pass runs on the device.
     * @internal
     */
    public static devicePass = true;

    /* *
     *
     *  Constructor
     *
     * */

    public constructor(series: Series) {
        this.series = series;

        // Appending rows replaces the column object but leaves every
        // earlier row where it was, so the table says which row the
        // change starts at and only those need to cross again.
        this.unwatch = addEvent(
            series.dataTable,
            'afterSetRows',
            (e: { rowIndex?: number }): void => {
                const at = e.rowIndex;

                if (isNumber(at)) {
                    this.dirtyFrom = Math.min(
                        this.dirtyFrom ?? Infinity, at
                    );
                }
            }
        );
    }

    /* *
     *
     *  Properties
     *
     * */

    /** @internal */
    public series: Series;

    /**
     * Largest coordinate offset written on each axis, in domain units.
     * Block origins only help while it stays small, so this is what makes
     * the precision of a given series measurable rather than assumed.
     * @internal
     */
    public spread = { x: 0, y: 0 };

    /**
     * Distance along the drawn path to each point. Binding 4 of the
     * layout every shader of the module shares, so the base owns the
     * buffer; what a subclass measures into it is its own business.
     * @internal
     */
    protected arcBuffer?: GPUBuffer;

    /** Raw x and y columns, as the bytes a double occupies. @internal */
    protected rawXBuffer?: GPUBuffer;

    /** @internal */
    protected rawYBuffer?: GPUBuffer;

    /** @internal */
    protected rawCapacity = 0;

    /** Per-block min, max and spread, written by the data pass. @internal */
    protected boundsBuffer?: GPUBuffer;

    /** @internal */
    protected boundsRead?: GPUBuffer;

    /** @internal */
    protected boundsCapacity = 0;

    /** Origins as pairs of f32, which the pass subtracts. @internal */
    protected originPairBuffer?: GPUBuffer;

    /** @internal */
    protected dataParams?: GPUBuffer;

    /** @internal */
    protected dataGroup?: GPUBindGroup;

    /** Column width the bind group was built for. @internal */
    protected dataWide?: boolean;

    /**
     * Set while a readback of the bounds is in flight, so that a redraw
     * in between does not start a second one.
     * @internal
     */
    protected boundsPending = false;

    /** Whether the buffer was built by the data pass. @internal */
    protected usingDevicePass = false;

    /**
     * Whether the columns reached the device as their own bytes, with
     * no walk over the rows to convert or interleave them.
     * @internal
     */
    public directUpload = false;

    /**
     * First row the table reported as changed since the last upload;
     * every earlier row is known to be untouched.
     * @internal
     */
    protected dirtyFrom?: number;

    /** Releases the table listener. @internal */
    private unwatch: Function;

    /**
     * False until the data pass has reported its bounds. The extremes
     * are unknown until then, which the axis is told rather than guessed.
     * @internal
     */
    protected boundsKnown = false;

    /** Graph, in the clipped and animated series group. @internal */
    protected surface?: GPUSurface;

    /** Markers, in the unclipped marker group. @internal */
    protected markerSurface?: GPUSurface;

    /** The x column, as f32. @internal */
    protected buffer?: GPUBuffer;

    /** The y column, kept apart so an f32 column needs no interleaving. */
    protected yBuffer?: GPUBuffer;

    /** @internal */
    protected uniformBuffer?: GPUBuffer;

    /**
     * The marker group keeps its own transform, so its surface needs its
     * own mapping and cannot share the one above.
     * @internal
     */
    protected markerUniformBuffer?: GPUBuffer;

    /** @internal */
    protected uniformBytes = new ArrayBuffer(UNIFORM_BYTES);

    /** Points carrying a label, by row. @internal */
    protected labelled: Record<number, Point> = {};

    /**
     * The point the hit test last answered with. The core tells hovers
     * apart by identity, so a fresh object each move would restart one.
     * @internal
     */
    protected hovered?: Point;

    /** @internal */
    protected bindGroup?: GPUBindGroup;

    /** @internal */
    protected markerBindGroup?: GPUBindGroup;

    /** @internal */
    protected capacity = 0;

    /** @internal */
    protected count = 0;

    /**
     * Columns the buffer was built from. The buffer holds every point, so
     * array identity is a sufficient dirty check.
     * @internal
     */
    protected sourceX?: ArrayLike<number>;

    /** @internal */
    protected sourceY?: ArrayLike<number>;

    /**
     * Whether the uploaded buffer had its nulls dropped. Toggling the
     * option leaves the columns untouched, so identity alone would miss
     * the change.
     * @internal
     */
    protected sourceConnect?: boolean;

    /**
     * Lowest and highest y of each block of rows, built with the buffer.
     * @internal
     */
    protected blockMin = new Float64Array(0);

    /** @internal */
    protected blockMax = new Float64Array(0);

    /** @internal */
    protected zoneBuffer?: GPUBuffer;

    /** @internal */
    protected zoneCount = 0;

    /** @internal */
    protected originBuffer?: GPUBuffer;

    /** @internal */
    protected originCapacity = 0;

    /**
     * Origin of each block, in data units and double precision. Their
     * distance from the domain minimum is what reaches the GPU, and it
     * changes with every zoom.
     * @internal
     */
    protected blockOriginX = new Float64Array(0);

    /** @internal */
    protected blockOriginY = new Float64Array(0);

    /** @internal */
    protected originData = new Float32Array(0);

    /**
     * Pack the uniforms and hand them to the device. The only place
     * that knows the layout, which runs in the order the shaders
     * declare it.
     * @internal
     */
    protected writeUniforms(u: Uniforms, target: GPUBuffer): void {
        const bytes = this.uniformBytes,
            floats = new Float32Array(bytes),
            ints = new Uint32Array(bytes);

        floats[0] = u.origin[0];
        floats[1] = u.origin[1];
        floats[2] = u.scale[0];
        floats[3] = u.scale[1];
        floats[4] = u.span[0];
        floats[5] = u.span[1];
        floats[6] = u.viewport[0];
        floats[7] = u.viewport[1];
        floats[8] = u.halfWidth;
        floats[9] = u.radius;
        floats[10] = u.ordSlope;
        floats[11] = u.ordOffset;
        ints[12] = u.count;
        ints[13] = u.zoneCount;
        ints[14] = u.step;
        ints[15] = u.swap;

        for (let i = 0; i < DASH_SLOTS; i++) {
            floats[16 + i] = u.dash[i] ?? 0;
        }
        ints[24] = u.dash.length;
        floats[25] = u.dashPeriod;

        for (let i = 0; i < 4; i++) {
            // Alpha already runs zero to one, the channels do not.
            floats[28 + i] = u.fillColor[i] / (i < 3 ? 255 : 1);
            floats[32 + i] = u.lineColor[i] / (i < 3 ? 255 : 1);
        }
        floats[36] = u.stroke;
        ints[37] = u.paint;
        ints[38] = u.symbol;
        floats[39] = u.reach;

        GPUContext.device!.queue.writeBuffer(target, 0, bytes);
    }

    /**
     * Upload the whole series, not only the visible points: the shader
     * maps the domain, so zoom and pan only rewrite uniforms.
     * @internal
     */
    public buildBuffer(): void {
        const series = this.series,
            xData = series.getColumn('x'),
            yData = series.getColumn('y'),
            length = Math.min(xData.length, yData.length);

        // Nulls are dropped rather than uploaded, which closes the gap
        // they would otherwise leave in the strip.
        const connect = !!series.options.connectNulls;

        if (
            xData === this.sourceX &&
            yData === this.sourceY &&
            connect === this.sourceConnect
        ) {
            return;
        }

        // Rows appended to a table this renderer already holds: send
        // the tail rather than the whole buffer again.
        if (
            connect === this.sourceConnect &&
            this.appendRows(xData, yData, length)
        ) {
            return;
        }

        // The rows behind these are about to change.
        this.dirtyFrom = void 0;
        this.invalidate();
        this.hovered = void 0;

        if (
            this.uploadDirect(xData, yData, length, connect) ||
            this.buildOnDevice(xData, yData, length, connect)
        ) {
            return;
        }

        const flatX = new Float32Array(length),
            flatY = new Float32Array(length),
            originBlocks = Math.max(1, Math.ceil(length / BLOCK)),
            originX = new Float64Array(originBlocks),
            originY = new Float64Array(originBlocks),
            blocks = Math.ceil(length / BLOCK),
            blockMin = new Float64Array(blocks).fill(Infinity),
            blockMax = new Float64Array(blocks).fill(-Infinity);

        let written = 0,
            baseX = 0,
            baseY = 0,
            spreadX = 0,
            spreadY = 0;

        for (let i = 0; i < length; i++) {
            const value = yData[i];

            // The index stays in step with the rows of the series, which
            // is what the extremes and the hit test are expressed in.
            if (isNumber(value)) {
                const b = i >> BLOCK_SHIFT;

                if (value < blockMin[b]) {
                    blockMin[b] = value;
                }
                if (value > blockMax[b]) {
                    blockMax[b] = value;
                }
            } else if (connect) {
                continue;
            }

            // Each block of the buffer carries its own origin, so the
            // offsets stay small enough for f32 however large the data.
            if (!(written & (BLOCK - 1))) {
                const at = written >> BLOCK_SHIFT;

                baseX = originX[at] = xData[i];
                baseY = originY[at] = isNumber(value) ? value : 0;
            }

            const offsetX = xData[i] - baseX,
                offsetY = isNumber(value) ? value - baseY : NaN;

            spreadX = Math.max(spreadX, Math.abs(offsetX));
            if (isNumber(value)) {
                spreadY = Math.max(spreadY, Math.abs(offsetY));
            }

            flatX[written] = offsetX;
            // Null and undefined become NaN, which breaks the strip.
            flatY[written] = offsetY;
            written++;
        }

        this.blockMin = blockMin;
        this.blockMax = blockMax;
        this.usingDevicePass = false;
        this.directUpload = false;
        this.boundsKnown = true;

        this.ensureColumns(Math.max(16, (written + BLOCK) * 4));

        GPUContext.device!.queue.writeBuffer(
            this.buffer!, 0, flatX.subarray(0, written)
        );
        GPUContext.device!.queue.writeBuffer(
            this.yBuffer!, 0, flatY.subarray(0, written)
        );

        const used = Math.max(1, Math.ceil(written / BLOCK)),
            originBytes = Math.max(ORIGIN_BYTES, used * ORIGIN_BYTES);

        if (!this.originBuffer || this.originCapacity < originBytes) {
            this.originBuffer?.destroy();
            this.originBuffer = GPUContext.createStorageBuffer(originBytes);
            this.originCapacity = originBytes;
            this.bindGroup = this.markerBindGroup = void 0;
        }

        this.blockOriginX = originX.subarray(0, used);
        this.blockOriginY = originY.subarray(0, used);
        this.originData = new Float32Array(used * 2);

        // The largest offset an entry of the buffer holds. Precision in
        // pixels is this times 2^-24 over the units a pixel covers, so it
        // is what tells whether the block origins are tight enough.
        this.spread.x = spreadX;
        this.spread.y = spreadY;

        this.count = written;
        this.sourceX = xData;
        this.sourceY = yData;
        this.sourceConnect = connect;
    }

    /**
     * Upload where each block sits above the lower end of the domain.
     *
     * The subtraction happens here, in double precision, rather than in
     * the shader: cancelling two large floats there relies on the
     * compiler keeping the order of the additions, which it is free not
     * to do, and a reassociated sum loses every digit the split was
     * meant to save.
     * @internal
     */
    protected placeOrigins(xMin: number, yMin: number): void {
        const data = this.originData,
            originX = this.blockOriginX,
            originY = this.blockOriginY;

        for (let b = 0; b < originX.length; b++) {
            data[b * 2] = originX[b] - xMin;
            data[b * 2 + 1] = originY[b] - yMin;
        }

        GPUContext.device!.queue.writeBuffer(this.originBuffer!, 0, data);
    }

    /**
     * Upload the zones, always at least one: the last stands for the
     * color of the series and has no bound, so an unzoned series needs
     * no case of its own. Reports whether more than one color applies.
     * @internal
     */
    protected buildZones(): boolean {
        const series = this.series,
            container = series.chart.container,
            zones = series.zones,
            count = Math.max(1, zones.length),
            data = new Float32Array(count * ZONE_BYTES / 4);

        for (let i = 0; i < count; i++) {
            const zone = zones[i],
                rgba = resolveColor(
                    (zone?.color as string) || series.color as string,
                    container
                ),
                at = i * ZONE_BYTES / 4;

            data[at] = rgba[0] / 255;
            data[at + 1] = rgba[1] / 255;
            data[at + 2] = rgba[2] / 255;
            data[at + 3] = rgba[3];
            // The last zone is never compared against its value.
            // Measured from the lower end of the domain, as the shader
            // reconstructs a fragment's value.
            data[at + 4] = isNumber(zone?.value) ?
                zone.value - (series.yAxis.min as number) :
                Infinity;
        }

        if (this.zoneCount !== count) {
            this.zoneBuffer?.destroy();
            this.zoneBuffer = GPUContext.createStorageBuffer(
                count * ZONE_BYTES
            );
            this.zoneCount = count;
            this.bindGroup = this.markerBindGroup = void 0;
        }

        GPUContext.device!.queue.writeBuffer(this.zoneBuffer!, 0, data);

        return count > 1;
    }

    /** Everything but the uniforms is shared between the two. @internal */
    protected buildBindGroup(uniforms: GPUBuffer): GPUBindGroup {
        return GPUContext.device!.createBindGroup({
            layout: GPUContext.bindGroupLayout(),
            entries: [
                { binding: 0, resource: { buffer: uniforms } },
                { binding: 1, resource: { buffer: this.buffer! } },
                { binding: 5, resource: { buffer: this.yBuffer! } },
                { binding: 2, resource: { buffer: this.zoneBuffer! } },
                { binding: 3, resource: { buffer: this.originBuffer! } },
                { binding: 4, resource: { buffer: this.arcBuffer! } }
            ]
        });
    }

    /**
     * Lowest and highest y over the rows the core would scan.
     *
     * The rows in view form one range of the sorted x column, so its ends
     * come from a binary search and the inside is read one block at a
     * time. A cropped table is already that range, offset by `cropStart`.
     *
     * The core keeps one point beyond each edge, which the range mirrors.
     * @internal
     */
    public extremes(): DataExtremesObject {
        // The data pass reports the bounds a frame after it runs, and
        // an axis handles not knowing them better than being told a
        // wrong pair: it draws no ticks until the readback lands.
        if (!this.boundsKnown && this.usingDevicePass) {
            return {} as DataExtremesObject;
        }

        const series = this.series,
            xAxis = series.xAxis,
            xData = series.getColumn('x'),
            yData = series.getColumn('y'),
            cropStart = series.cropped ? (series.cropStart || 0) : 0,
            rowCount = series.dataTable.getModified().rowCount;

        let lo = cropStart,
            hi = cropStart + rowCount - 1;

        if (!series.cropped && xAxis) {
            const { min, max } = xAxis.getExtremes();

            lo = Math.max(0, rowsBefore(xData, min) - 1);
            hi = Math.min(xData.length - 1, rowsBefore(xData, max, true));
        }

        let dataMin = Infinity,
            dataMax = -Infinity;

        const scan = (from: number, to: number): void => {
            for (let i = from; i <= to; i++) {
                const value = yData[i];

                if (isNumber(value)) {
                    if (value < dataMin) {
                        dataMin = value;
                    }
                    if (value > dataMax) {
                        dataMax = value;
                    }
                }
            }
        };

        const firstWhole = Math.ceil(lo / BLOCK),
            lastWhole = Math.floor((hi + 1) / BLOCK) - 1;

        if (lastWhole < firstWhole) {
            scan(lo, hi);
        } else {
            scan(lo, firstWhole * BLOCK - 1);

            for (let b = firstWhole; b <= lastWhole; b++) {
                if (this.blockMin[b] < dataMin) {
                    dataMin = this.blockMin[b];
                }
                if (this.blockMax[b] > dataMax) {
                    dataMax = this.blockMax[b];
                }
            }

            scan((lastWhole + 1) * BLOCK, hi);
        }

        return {
            dataMin: dataMin === Infinity ? void 0 : dataMin,
            dataMax: dataMax === -Infinity ? void 0 : dataMax
        };
    }

    /**
     * Nearest point, without a k-d tree or mock points. Reads the x
     * column as sorted, which `requireSorting` states it is.
     *
     * `compareX` carries the contract of `Series.searchPoint`: by x alone
     * when set, by plane distance otherwise, which is what
     * `findNearestPointBy: 'xy'` and a shared tooltip ask for.
     * @internal
     */
    public hitAt(e: PointerEvent, compareX?: boolean): (Point|undefined) {
        const series = this.series,
            xData = series.getColumn('x');

        if (!xData.length) {
            return void 0;
        }

        // Chart coordinates: `toValue` subtracts the axis position itself.
        // An inverted chart lays the x axis down the screen.
        const value = series.xAxis.toValue(
            series.chart.inverted ? e.chartY : e.chartX
        );

        let low = Math.min(rowsBefore(xData, value), xData.length - 1);

        if (
            low > 0 &&
            Math.abs(xData[low - 1] - value) < Math.abs(xData[low] - value)
        ) {
            low--;
        }

        if (!series.options.nullInteraction) {
            low = this.firstValid(low, value);
        }

        return this.materialize(
            compareX ? low : this.nearest(low, e),
            e
        );
    }

    /**
     * The row nearest to `from` that carries a value, since the k-d tree
     * of the core is built from valid points alone.
     * @internal
     */
    protected firstValid(from: number, value: number): number {
        const series = this.series,
            xData = series.getColumn('x'),
            yData = series.getColumn('y'),
            last = xData.length - 1;

        if (isNumber(yData[from])) {
            return from;
        }

        for (let step = 1; step <= last; step++) {
            const low = from - step,
                high = from + step,
                lowOk = low >= 0 && isNumber(yData[low]),
                highOk = high <= last && isNumber(yData[high]);

            if (lowOk && highOk) {
                return Math.abs(xData[low] - value) <=
                    Math.abs(xData[high] - value) ? low : high;
            }
            if (lowOk) {
                return low;
            }
            if (highOk) {
                return high;
            }
            if (low < 0 && high > last) {
                break;
            }
        }

        return from;
    }

    /**
     * Put a point where the axes currently place it. Separate from
     * creating it, since a point kept for a label outlives the zoom it
     * was created in.
     *
     * @internal
     */
    protected place(point: Point, index: number): void {
        const series = this.series,
            { xAxis, yAxis } = series,
            y = series.getColumn('y')[index],
            // The core's own terms, which differ from `toPixels` on an
            // inverted chart: there the axes change which way they run
            // but these two stay in the space the series group holds.
            plotX = xAxis.translate(
                series.getColumn('x')[index], false, false, false, true
            );

        // A null value has no position; the hit test treats its
        // contribution along y as zero rather than as a distance.
        point.plotX = point.clientX = plotX;
        point.plotY = isNumber(y) ?
            yAxis.translate(y, false, true, false, true) :
            void 0;
        point.isInside = series.isPointInside(point);

        // The hover state and the label are drawn in SVG from the color
        // of the point, which is the zone's rather than the series' one.
        point.zone = series.zones.length ? point.getZone() : void 0;
    }

    /** The `Point` for one row of the series. @internal */
    protected pointAt(index: number): Point {
        const series = this.series,
            x = series.getColumn('x')[index],
            PointClass = series.pointClass,
            point = new PointClass(
                series, [x, series.getColumn('y')[index]], x
            );

        point.index = index;
        point.category = x as unknown as string;
        point.key = point.category;
        this.place(point, index);

        return point;
    }

    /**
     * The points the core should label, kept from one draw to the next:
     * it stores the label element on the point and updates it rather
     * than building a new one, so a throwaway point would leave the old
     * label behind.
     *
     * @internal
     */
    public labelPoints(): Array<Point> {
        const kept = this.labelled,
            next: Record<number, Point> = {},
            points: Array<Point> = [];

        for (const index of this.labelRows()) {
            const point = kept[index] || this.pointAt(index);

            if (kept[index]) {
                this.place(point, index);
            }
            next[index] = point;
            points.push(point);
        }

        for (const index of Object.keys(kept)) {
            if (!next[index as unknown as number]) {
                kept[index as unknown as number].destroyElements();
            }
        }

        this.labelled = next;

        return points;
    }

    /**
     * Rows that carry a label: the ones in view, narrowed by the filter
     * where it reads a column this path has. The core applies the filter
     * again, so narrowing here only saves points, never decides them.
     *
     * @internal
     */
    protected labelRows(): Array<number> {
        const series = this.series,
            cropStart = series.cropped ? (series.cropStart || 0) : 0,
            rowCount = series.dataTable.getModified().rowCount,
            filter = series.options.dataLabels &&
                splat(series.options.dataLabels)[0]?.filter,
            onColumn = filter &&
                (filter.property === 'x' || filter.property === 'y'),
            column = onColumn ?
                series.getColumn(filter.property as string) :
                void 0,
            rows: Array<number> = [];

        for (let i = cropStart; i < cropStart + rowCount; i++) {
            if (!column || !filter || passes(column[i], filter)) {
                rows.push(i);
            }
        }

        return rows;
    }

    /**
     * The point for a row, reused across hits so the core keeps seeing
     * one hover rather than a new object each time.
     *
     * @internal
     */
    protected keep(index: number): Point {
        if (this.hovered?.index === index) {
            // The axes may have moved under it since the last hit.
            this.place(this.hovered, index);
        } else {
            this.hovered = this.pointAt(index);
        }
        return this.hovered;
    }

    /**
     * The point at an exact x, which a shared tooltip collects from
     * every series it covers. The column is sorted, so one search
     * settles it.
     *
     * @internal
     */
    public pointAtX(x: number): (Point|undefined) {
        const series = this.series,
            xData = series.getColumn('x'),
            at = rowsBefore(xData, x);

        if (
            xData[at] !== x ||
            (
                !series.options.nullInteraction &&
                !isNumber(series.getColumn('y')[at])
            )
        ) {
            return void 0;
        }

        return this.keep(at);
    }

    /**
     * The point for a single hit, with the `dist` and `distX` that
     * `Pointer.findNearestKDPoint` ranks the series by. The core sets
     * those in its k-d tree search, which this path replaces.
     *
     * @internal
     */
    protected materialize(index: number, e: PointerEvent): Point {
        const { xAxis, yAxis } = this.series,
            point = this.keep(index),
            dx = e.chartX - xAxis.pos - (point.plotX as number),
            dy = isNumber(point.plotY) ?
                e.chartY - yAxis.pos - point.plotY :
                0;

        point.dist = Math.sqrt(dx * dx + dy * dy);
        point.distX = Math.abs(dx);

        return point;
    }
    /* *
     *
     *  Abstract
     *
     * */

    /**
     * Row nearest to the pointer, which only a subclass can answer: the
     * distance runs to the shape it draws, not to the point.
     * @internal
     */
    protected abstract nearest(seed: number, e: PointerEvent): number;

    /**
     * Put the series marks on the canvas. What those marks are is the
     * one thing a renderer exists to decide.
     * @internal
     */
    public abstract draw(): void;

    /**
     * Hold the groups the marks are drawn into, before the core renders
     * the series around them.
     * @internal
     */
    public abstract prepareMarkers(): void;

    /**
     * Called where the vertex buffer is about to be rebuilt, so that a
     * subclass can drop anything it measured from the old rows.
     * @internal
     */
    protected invalidate(): void {
        // Nothing to drop here; see the line renderer for the arcs.
    }

    /* *
     *
     *  Functions
     *
     * */

    /**
     * Send the rows added since the last upload, leaving the rest of the
     * buffer where it is.
     *
     * Each block carries its own origin, so a chunk can only be written
     * directly while it falls inside blocks that already have one; the
     * first row of a new block would need one computed, and that is the
     * boundary this stops at.
     *
     * @internal
     */
    private appendRows(
        xData: ArrayLike<number>,
        yData: ArrayLike<number>,
        length: number
    ): boolean {
        const from = this.dirtyFrom,
            blocks = Math.ceil(length / BLOCK);

        // Nothing reported, or the change reaches rows already drawn:
        // only a clean append to the end is handled here. A chunk that
        // opens a new block would need an origin computed for it, which
        // is a rebuild.
        if (
            !isNumber(from) ||
            from !== this.count ||
            length <= from ||
            !this.buffer ||
            !this.yBuffer ||
            this.capacity < length * 4 ||
            blocks > this.blockOriginX.length ||
            this.usingDevicePass
        ) {
            return false;
        }

        const added = length - from,
            chunkX = new Float32Array(added),
            chunkY = new Float32Array(added),
            blockMin = this.blockMin,
            blockMax = this.blockMax;

        for (let i = from; i < length; i++) {
            const b = i >> BLOCK_SHIFT,
                value = yData[i];

            chunkX[i - from] = xData[i] - this.blockOriginX[b];
            chunkY[i - from] = isNumber(value) ?
                value - this.blockOriginY[b] :
                NaN;

            if (isNumber(value)) {
                if (value < blockMin[b]) {
                    blockMin[b] = value;
                }
                if (value > blockMax[b]) {
                    blockMax[b] = value;
                }
            }
        }

        const device = GPUContext.device!;

        device.queue.writeBuffer(this.buffer, from * 4, chunkX);
        device.queue.writeBuffer(this.yBuffer, from * 4, chunkY);

        this.count = length;
        this.hovered = void 0;
        this.dirtyFrom = void 0;
        this.sourceX = xData;
        this.sourceY = yData;

        return true;
    }

    /**
     * Send f32 columns to the device as they stand.
     *
     * The block origins exist to keep a double's precision inside an
     * f32 offset. A column that is already f32 has no precision left to
     * protect: either its values fit, and no origin is needed, or they
     * did not, and they were rounded before this series ever saw them.
     * So the origins are zero and the columns are copied, with no walk
     * over the rows at all.
     *
     * The extremes still need the lowest and highest y, which is one
     * comparison per row and nothing else.
     *
     * @internal
     */
    private uploadDirect(
        xData: ArrayLike<number>,
        yData: ArrayLike<number>,
        length: number,
        connect: boolean
    ): boolean {
        if (
            connect ||
            !(xData instanceof Float32Array) ||
            !(yData instanceof Float32Array) ||
            !length
        ) {
            return false;
        }

        const blocks = Math.ceil(length / BLOCK),
            blockMin = new Float64Array(blocks).fill(Infinity),
            blockMax = new Float64Array(blocks).fill(-Infinity);

        // Only the bounds need the rows. A NaN fails both comparisons,
        // so nulls drop out without a check of their own, and the block
        // index is advanced rather than recomputed per row.
        for (let b = 0; b < blocks; b++) {
            const from = b << BLOCK_SHIFT,
                to = Math.min(from + BLOCK, length);

            let low = Infinity,
                high = -Infinity;

            for (let i = from; i < to; i++) {
                const value = yData[i];

                if (value < low) {
                    low = value;
                }
                if (value > high) {
                    high = value;
                }
            }

            blockMin[b] = low;
            blockMax[b] = high;
        }

        this.ensureColumns(Math.max(16, (length + BLOCK) * 4));

        const device = GPUContext.device!;

        // The whole point: the columns cross as their own bytes.
        device.queue.writeBuffer(this.buffer!, 0, xData);
        device.queue.writeBuffer(this.yBuffer!, 0, yData);

        const originBytes = Math.max(ORIGIN_BYTES, blocks * ORIGIN_BYTES);

        if (!this.originBuffer || this.originCapacity < originBytes) {
            this.originBuffer?.destroy();
            this.originBuffer = GPUContext.createStorageBuffer(originBytes);
            this.originCapacity = originBytes;
            this.bindGroup = this.markerBindGroup = void 0;
        }

        this.blockOriginX = new Float64Array(blocks);
        this.blockOriginY = new Float64Array(blocks);
        this.originData = new Float32Array(blocks * 2);
        this.blockMin = blockMin;
        this.blockMax = blockMax;
        // No origins are subtracted, so an offset is the value itself;
        // the spread says nothing here and is left at zero.
        this.spread.x = this.spread.y = 0;
        this.count = length;
        this.sourceX = xData;
        this.sourceY = yData;
        this.sourceConnect = connect;
        this.usingDevicePass = false;
        this.directUpload = true;
        this.boundsKnown = true;

        return true;
    }

    /**
     * Hold the two column buffers at the given size.
     * @internal
     */
    protected ensureColumns(bytes: number): void {
        if (!this.buffer || this.capacity < bytes) {
            this.buffer?.destroy();
            this.yBuffer?.destroy();
            this.buffer = GPUContext.createStorageBuffer(bytes);
            this.yBuffer = GPUContext.createStorageBuffer(bytes);
            this.capacity = bytes;
            this.bindGroup = this.markerBindGroup = void 0;
            this.dataGroup = void 0;
        }
    }

    /**
     * Build the vertex buffer on the device, which is possible when both
     * columns are double arrays and no null has to be compacted away.
     * The CPU then reads one row per block, for the origins, instead of
     * every row; the pass does the rest and reports the bounds back.
     *
     * Returns false where the columns are of a shape the pass cannot
     * take, leaving the caller to walk them here.
     *
     * @internal
     */
    private buildOnDevice(
        xData: ArrayLike<number>,
        yData: ArrayLike<number>,
        length: number,
        connect: boolean
    ): boolean {
        // Compacting nulls away renumbers the rows, which a pass cannot
        // do without a prefix sum over the whole column.
        // Off by default: the pass is correct but costs the device
        // after a handful of charts, which is the open defect in the
        // TODO. The CPU walk below is what ships until that is found.
        if (!GPURenderer.devicePass) {
            return false;
        }

        // Doubles are walked here rather than on the device: the pass
        // reassembles them from their halves and the result drifts, by
        // 59 392 ms on a timestamp column, which shows as marks beside
        // the axis once zoomed in. See the TODO.
        const wide = false &&
            xData instanceof Float64Array &&
            yData instanceof Float64Array,
            narrow = xData instanceof Float32Array &&
                yData instanceof Float32Array;

        if (connect || !(wide || narrow) || !length) {
            return false;
        }

        const blocks = Math.ceil(length / BLOCK),
            originX = new Float64Array(blocks),
            originY = new Float64Array(blocks),
            // Each origin as the two f32 that sum to it, which is what
            // lets the pass subtract without losing the low bits.
            pairs = new Float32Array(blocks * 4);

        // One row per block, so this walk is a thousandth of the column.
        for (let b = 0; b < blocks; b++) {
            const at = b << BLOCK_SHIFT,
                x = xData[at],
                y = yData[at],
                baseY = isNumber(y) ? y : 0;

            originX[b] = x;
            originY[b] = baseY;

            const splitX = splitPair(x),
                splitY = splitPair(baseY);

            pairs[b * 4] = splitX[0];
            pairs[b * 4 + 1] = splitX[1];
            pairs[b * 4 + 2] = splitY[0];
            pairs[b * 4 + 3] = splitY[1];
        }

        const device = GPUContext.device!,
            // An f32 column crosses at half the width of a double, and
            // needs no reassembly on the far side.
            rawBytes = length * (wide ? 8 : 4),
            boundsBytes = blocks * 16;

        // Switching column width changes the pipeline, and with it the
        // layout the bind group was made against.
        if (this.dataWide !== wide) {
            this.dataWide = wide;
            this.dataGroup = void 0;
        }

        if (!this.rawXBuffer || this.rawCapacity < rawBytes) {
            this.rawXBuffer?.destroy();
            this.rawYBuffer?.destroy();
            this.rawXBuffer = GPUContext.createStorageBuffer(rawBytes);
            this.rawYBuffer = GPUContext.createStorageBuffer(rawBytes);
            this.rawCapacity = rawBytes;
            this.dataGroup = void 0;
        }

        if (!this.boundsBuffer || this.boundsCapacity < boundsBytes) {
            this.boundsBuffer?.destroy();
            this.boundsRead?.destroy();
            this.originPairBuffer?.destroy();
            this.boundsBuffer = GPUContext.createResultBuffer(boundsBytes);
            this.boundsRead = GPUContext.createReadBuffer(boundsBytes);
            this.originPairBuffer =
                GPUContext.createStorageBuffer(blocks * 16);
            this.boundsCapacity = boundsBytes;
            this.dataGroup = void 0;
        }

        this.ensureColumns(Math.max(16, (length + BLOCK) * 4));

        // The drawing pipelines read the origins as offsets from the
        // domain, which `placeOrigins` refreshes on every zoom.
        const originBytes = Math.max(ORIGIN_BYTES, blocks * ORIGIN_BYTES);

        if (!this.originBuffer || this.originCapacity < originBytes) {
            this.originBuffer?.destroy();
            this.originBuffer = GPUContext.createStorageBuffer(originBytes);
            this.originCapacity = originBytes;
            this.bindGroup = this.markerBindGroup = void 0;
        }

        // A struct in the uniform address space takes 16-byte alignment.
        this.dataParams ||= GPUContext.createUniformBuffer(16);

        // The columns go over as they are; no walk, no copy.
        device.queue.writeBuffer(this.rawXBuffer!, 0, xData);
        device.queue.writeBuffer(this.rawYBuffer!, 0, yData);
        device.queue.writeBuffer(this.originPairBuffer!, 0, pairs);
        device.queue.writeBuffer(
            this.dataParams, 0, new Uint32Array([length, 0, 0, 0])
        );

        const pipeline = GPUContext.computePipeline(
            wide ? 'gpu-data-f64' : 'gpu-data-f32',
            dataShader(wide)
        );

        this.dataGroup ||= device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: { buffer: this.rawXBuffer! } },
                { binding: 1, resource: { buffer: this.rawYBuffer! } },
                { binding: 2, resource: { buffer: this.originPairBuffer! } },
                { binding: 3, resource: { buffer: this.buffer! } },
                { binding: 4, resource: { buffer: this.boundsBuffer! } },
                { binding: 5, resource: { buffer: this.dataParams } },
                { binding: 6, resource: { buffer: this.yBuffer! } }
            ]
        });

        const encoder = device.createCommandEncoder(),
            pass = encoder.beginComputePass();

        pass.setPipeline(pipeline);
        pass.setBindGroup(0, this.dataGroup);
        pass.dispatchWorkgroups(blocks);
        pass.end();
        encoder.copyBufferToBuffer(
            this.boundsBuffer!, 0, this.boundsRead!, 0, boundsBytes
        );
        device.queue.submit([encoder.finish()]);

        this.blockOriginX = originX;
        this.blockOriginY = originY;
        this.originData = new Float32Array(blocks * 2);
        this.count = length;
        this.sourceX = xData;
        this.sourceY = yData;
        this.sourceConnect = connect;

        // Until the readback lands the axis has nothing to scale to.
        this.usingDevicePass = true;
        this.directUpload = false;
        this.boundsKnown = false;
        this.readBounds(blocks);

        return true;
    }

    /**
     * Collect the bounds the data pass wrote. The axis is left without
     * extremes until they arrive, and the chart redrawn once they do,
     * which is one frame rather than a stall on the main thread.
     *
     * @internal
     */
    private readBounds(blocks: number): void {
        if (this.boundsPending) {
            return;
        }

        const read = this.boundsRead!;

        this.boundsPending = true;

        const collected = (): void => {
            this.boundsPending = false;

            // Released here where the series was destroyed meanwhile.
            if (this.boundsRead !== read) {
                read.unmap();
                read.destroy();
                return;
            }

            const series = this.series,
                chart = series.chart;


            const got = new Float32Array(read.getMappedRange().slice(0));

            read.unmap();

            const min = new Float64Array(blocks),
                max = new Float64Array(blocks);
            let spreadX = 0,
                spreadY = 0;

            for (let b = 0; b < blocks; b++) {
                min[b] = got[b * 4];
                max[b] = got[b * 4 + 1];
                spreadX = Math.max(spreadX, got[b * 4 + 2]);
                spreadY = Math.max(spreadY, got[b * 4 + 3]);
            }

            this.blockMin = min;
            this.blockMax = max;
            this.spread.x = spreadX;
            this.spread.y = spreadY;
            this.boundsKnown = true;

            if (chart && typeof chart.index !== 'undefined') {
                series.isDirty = true;
                chart.redraw(false);
            }
        };

        // A destroyed buffer rejects the map; there is nothing to
        // collect then, and nothing to report.
        void read.mapAsync(GPUMapMode.READ).then(collected, (): void => {
            this.boundsPending = false;
        });
    }

    /**
     * Release what this class allocated. A subclass with buffers of its
     * own overrides this and calls back.
     * @internal
     */
    public destroy(): void {
        this.unwatch();

        for (const index of Object.keys(this.labelled)) {
            this.labelled[index as unknown as number].destroyElements();
        }
        this.labelled = {};
        this.hovered = void 0;

        this.rawXBuffer?.destroy();
        this.rawYBuffer?.destroy();
        this.boundsBuffer?.destroy();
        this.originPairBuffer?.destroy();
        this.dataParams?.destroy();
        this.rawXBuffer = this.rawYBuffer = void 0;
        this.boundsBuffer = void 0;
        this.originPairBuffer = this.dataParams = void 0;
        this.dataGroup = void 0;

        // Destroying a buffer whose map is still in flight loses the
        // device, so the readback is left to release its own.
        const read = this.boundsRead;

        this.boundsRead = void 0;

        if (read && !this.boundsPending) {
            read.destroy();
        }

        this.buffer?.destroy();
        this.yBuffer?.destroy();
        this.yBuffer = void 0;
        this.uniformBuffer?.destroy();
        this.markerUniformBuffer?.destroy();
        this.zoneBuffer?.destroy();
        this.originBuffer?.destroy();
        this.surface?.destroy();
        this.markerSurface?.destroy();
        this.buffer = this.uniformBuffer = void 0;
        this.markerUniformBuffer = void 0;
        this.zoneBuffer = this.originBuffer = void 0;
        this.bindGroup = this.markerBindGroup = void 0;
        this.surface = this.markerSurface = void 0;
    }

}

/* *
 *
 *  Default Export
 *
 * */

/** @internal */
export default GPURenderer;
