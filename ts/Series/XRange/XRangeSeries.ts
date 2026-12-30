/* *
 *
 *  X-range series module
 *
 *  (c) 2010-2026 Highsoft AS
 *  Author: Torstein Hønsi, Lars A. V. Cabrera
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *
 * */

'use strict';

/* *
 *
 *  Imports
 *
 * */

import type Axis from '../../Core/Axis/Axis';
import type ColumnMetricsObject from '../Column/ColumnMetricsObject';
import type DataTableCore from '../../Data/DataTableCore';
import type SeriesClass from '../../Core/Series/Series';
import type {
    XRangePointOptions,
    XRangePointPartialFillOptions
} from './XRangePointOptions';
import type XRangeSeriesOptions from './XRangeSeriesOptions';
import type SVGAttributes from '../../Core/Renderer/SVG/SVGAttributes';

import H from '../../Core/Globals.js';
const {
    composed,
    noop
} = H;
import Color from '../../Core/Color/Color.js';
const { parse: color } = Color;
import ColumnSeries from '../Column/ColumnSeries.js';
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import XRangeSeriesDefaults from './XRangeSeriesDefaults.js';
import XRangePoint from './XRangePoint.js';
import {
    addEvent,
    clamp,
    crisp,
    defined,
    extend,
    find,
    isNumber,
    isObject,
    merge,
    pushUnique,
    relativeLength
} from '../../Shared/Utilities.js';

/* *
 *
 *  Functions
 *
 * */

/**
 * Max x2 should be considered in xAxis extremes
 * @internal
 */
function onAxisAfterGetSeriesExtremes(
    this: Axis
): void {

    const time = this.chart.time;

    let dataMax: (number|undefined),
        modMax: (boolean|undefined);

    if (this.isXAxis) {
        dataMax = this.dataMax ?? -Number.MAX_VALUE;
        for (const series of this.series as Array<XRangeSeries>) {
            const column = (
                series.dataTable.getColumn('x2', true) ||
                series.dataTable.getColumn('end', true) ||
                []
            );

            for (let val of (column as any)) {
                if (typeof val === 'string') {
                    val = time.parse(val);
                }
                if (isNumber(val) && val > dataMax) {
                    dataMax = val;
                    modMax = true;
                }
            }
        }
        if (modMax) {
            this.dataMax = dataMax;
        }
    }
}

/* *
 *
 *  Class
 *
 * */

/**
 * @class
 * @name Highcharts.seriesTypes.xrange
 *
 * @augments Highcharts.Series
 */

class XRangeSeries extends ColumnSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    /** @internal */
    public static defaultOptions: XRangeSeriesOptions = merge(
        ColumnSeries.defaultOptions,
        XRangeSeriesDefaults
    );

    /* *
     *
     *  Static Functions
     *
     * */

    /** @internal */
    public static compose(
        AxisClass: typeof Axis
    ): void {

        if (pushUnique(composed, 'Series.XRange')) {
            addEvent(
                AxisClass,
                'afterGetSeriesExtremes',
                onAxisAfterGetSeriesExtremes
            );
        }

    }

    /* *
     *
     *  Properties
     *
     * */

    public data!: Array<XRangePoint>;
    public options!: XRangeSeriesOptions;
    public points!: Array<XRangePoint>;

    /* *
     *
     *  Functions
     *
     * */

    /**
     * @internal
     */
    public init(): void {
        super.init.apply(this, arguments);
        this.options.stacking = void 0; // #13161
    }

    /**
     * Borrow the column series metrics, but with swapped axes. This gives
     * free access to features like groupPadding, grouping, pointWidth etc.
     * @internal
     */
    public getColumnMetrics(): ColumnMetricsObject {
        const swapAxes = (): void => {
            for (const series of this.chart.series) {
                const xAxis = series.xAxis;
                series.xAxis = series.yAxis;
                series.yAxis = xAxis;
            }
        };

        swapAxes();

        const metrics = super.getColumnMetrics();

        swapAxes();

        return metrics;
    }

    /**
     * Override cropData to show a point where x or x2 is outside visible range,
     * but one of them is inside.
     * @internal
     */
    public cropData(
        table: DataTableCore,
        min: number,
        max: number
    ): SeriesClass.CropDataObject {

        // Replace xData with x2Data to find the appropriate cropStart
        const xData = table.getColumn('x') || [],
            x2Data = table.getColumn('x2');

        table.setColumn('x', x2Data, void 0, { silent: true });
        const croppedData = super.cropData(table, min, max);

        // Re-insert the cropped xData
        table.setColumn(
            'x',
            xData.slice(croppedData.start, croppedData.end),
            void 0,
            { silent: true }
        );

        return croppedData;
    }

    /**
     * Finds the index of an existing point that matches the given point
     * options.
     *
     * @internal
     *
     * @param {Highcharts.XRangePointOptions} options
     *        The options of the point.
     *
     * @return {number|undefined}
     *         Returns index of a matching point, or undefined if no match is
     *         found.
     */
    public findPointIndex(options: XRangePointOptions): (number|undefined) {
        const { cropStart, points } = this;
        const { id } = options;
        let pointIndex: (number|undefined);

        if (id) {
            const point = find(points, (point): boolean => point.id === id);
            pointIndex = point ? point.index : void 0;
        }

        if (typeof pointIndex === 'undefined') {
            const point = find(points, (point): boolean => (
                point.x === options.x &&
                point.x2 === options.x2 &&
                !point.touched
            ));
            pointIndex = point ? point.index : void 0;
        }

        // Reduce pointIndex if data is cropped
        if (
            this.cropped &&
            isNumber(pointIndex) &&
            isNumber(cropStart) &&
            pointIndex >= cropStart
        ) {
            pointIndex -= cropStart;
        }

        return pointIndex;
    }

    /** @internal */
    public alignDataLabel(point: XRangePoint): void {
        const oldPlotX = point.plotX;
        point.plotX = point.dlBox?.centerX ?? point.plotX;

        if (point.dataLabel && point.shapeArgs?.width) {
            point.dataLabel.css({
                width: `${point.shapeArgs.width}px`
            });
        }

        super.alignDataLabel.apply(this, arguments);
        point.plotX = oldPlotX;
    }

    /**
     * @internal
     */
    public translatePoint(point: XRangePoint): void {
        const xAxis = this.xAxis,
            yAxis = this.yAxis,
            metrics = this.columnMetrics,
            options = this.options,
            minPointLength = options.minPointLength || 0,
            oldColWidth = (point.shapeArgs?.width || 0) / 2,
            seriesXOffset = this.pointXOffset = metrics.offset,
            posX = point.x2 ?? ((point.x as any) + (point.len || 0)),
            borderRadius = options.borderRadius,
            plotTop = this.chart.plotTop,
            plotLeft = this.chart.plotLeft;


        let plotX = point.plotX,
            plotX2 = xAxis.translate(
                posX,
                0 as any,
                0 as any,
                0 as any,
                1 as any
            );

        const length = Math.abs((plotX2 as any) - (plotX as any)),
            inverted = this.chart.inverted,
            borderWidth = options.borderWidth ?? 1;

        let widthDifference,
            partialFill: number | XRangePointPartialFillOptions,
            yOffset = metrics.offset,
            pointHeight = Math.round(metrics.width),
            dlLeft,
            dlRight,
            dlWidth,
            clipRectWidth;

        if (minPointLength) {
            widthDifference = minPointLength - length;
            if (widthDifference < 0) {
                widthDifference = 0;
            }
            (plotX as any) -= widthDifference / 2;
            (plotX2 as any) += widthDifference / 2;
        }

        plotX = Math.max((plotX as any), -10);
        plotX2 = clamp(plotX2 as any, -10, xAxis.len + 10);

        // Handle individual pointWidth
        if (defined(point.options.pointWidth)) {
            yOffset -= (
                (Math.ceil(point.options.pointWidth) - pointHeight) / 2
            );
            pointHeight = Math.ceil(point.options.pointWidth);
        }

        // Apply pointPlacement to the Y axis
        if (
            options.pointPlacement &&
            isNumber(point.plotY) &&
            yAxis.categories
        ) {
            point.plotY = yAxis.translate(
                (
                    point.y as any),
                0 as any,
                1 as any,
                0 as any,
                1 as any,
                options.pointPlacement as any
            );
        }

        const x = crisp(Math.min(plotX, plotX2), borderWidth),
            x2 = crisp(Math.max(plotX, plotX2), borderWidth),
            width = x2 - x;

        const r = Math.min(
            relativeLength((
                typeof borderRadius === 'object' ?
                    (borderRadius as any).radius :
                    borderRadius || 0
            ), pointHeight),
            Math.min(width, pointHeight) / 2
        );

        const shapeArgs = {
            x,
            y: crisp((point.plotY || 0) + yOffset, borderWidth),
            width,
            height: pointHeight,
            r
        };

        point.shapeArgs = shapeArgs;

        // Rank data labels by the length of the bar. The point's `y` is a
        // category index here, so the generic value based rank would order
        // the labels by their row rather than by size (#23585).
        point.labelrank = point.options.labelrank ?? width;

        // Move tooltip to default position
        if (!inverted) {
            (point.tooltipPos as any)[0] -= oldColWidth +
            seriesXOffset -
            shapeArgs.width / 2;
        } else {
            (point.tooltipPos as any)[1] += seriesXOffset +
            oldColWidth;
        }


        // Align data labels inside the shape and inside the plot area
        dlLeft = shapeArgs.x;
        dlRight = dlLeft + shapeArgs.width;
        if (dlLeft < 0 || dlRight > xAxis.len) {
            dlLeft = clamp(dlLeft, 0, xAxis.len);
            dlRight = clamp(dlRight, 0, xAxis.len);
            dlWidth = dlRight - dlLeft;
            point.dlBox = merge(shapeArgs, {
                x: dlLeft,
                width: dlRight - dlLeft,
                centerX: dlWidth ? dlWidth / 2 : null
            }) as any;

        } else {
            point.dlBox = null as any;
        }

        // Tooltip position
        const tooltipPos: number[] = (point.tooltipPos as any);
        const xIndex = !inverted ? 0 : 1;
        const yIndex = !inverted ? 1 : 0;

        const tooltipYOffset = (
            this.columnMetrics ?
                this.columnMetrics.offset :
                -metrics.width / 2
        );

        // Centering tooltip position (#14147)
        if (inverted) {
            tooltipPos[xIndex] += shapeArgs.width / 2;
        } else {
            tooltipPos[xIndex] = clamp(
                tooltipPos[xIndex] +
                (xAxis.reversed ? -1 : 0) * shapeArgs.width,
                xAxis.left - plotLeft,
                xAxis.left + xAxis.len - plotLeft - 1
            );
        }
        tooltipPos[yIndex] = clamp(
            tooltipPos[yIndex] + (
                (inverted ? -1 : 1) * tooltipYOffset
            ),
            yAxis.top - plotTop,
            yAxis.top + yAxis.len - plotTop - 1
        );

        // Add a partShapeArgs to the point, based on the shapeArgs property
        partialFill = point.partialFill ?? 0;
        if (partialFill) {
        // Get the partial fill amount
            if (isObject(partialFill)) {
                partialFill = partialFill.amount || 0;
            }
            // If it was not a number, assume 0
            if (!isNumber(partialFill)) {
                partialFill = 0;
            }

            point.partShapeArgs = merge(shapeArgs);

            clipRectWidth = Math.max(
                Math.round(
                    length * partialFill + (point.plotX as any) -
                    plotX
                ),
                0
            );
            point.clipRectArgs = {
                x: xAxis.reversed ? // #10717
                    shapeArgs.x + length - clipRectWidth :
                    shapeArgs.x,
                y: shapeArgs.y,
                width: clipRectWidth,
                height: shapeArgs.height
            };
        }

        // Add formatting keys for tooltip and data labels. Use 'category' as
        // 'key' to ensure tooltip datetime formatting. Use 'name' only when
        // 'category' is undefined.
        point.key = point.category || point.name;
        point.yCategory = yAxis.categories?.[point.y ?? -1];
    }

    /**
     * @internal
     */
    public translate(): void {
        super.translate.apply(this, arguments);

        for (const point of this.points) {
            this.translatePoint(point);
        }
    }

    /**
     * Label only the drawn rows, and remove the labels of the other rows.
     *
     * @internal
     */
    public drawDataLabels(): void {
        const drawn: Array<XRangePoint> = [];

        for (const point of this.points) {
            if (this.isRowDrawn(point)) {
                drawn.push(point);
            } else {
                point.destroyElements({ dataLabel: 1 });
            }
        }
        super.drawDataLabels(drawn);
    }

    /**
     * Draws a single point in the series. Needed for partial fill.
     *
     * This override turns point.graphic into a group containing the
     * original graphic and an overlay displaying the partial fill.
     *
     * @internal
     *
     * @param {Highcharts.Point} point
     *        An instance of Point in the series.
     *
     * @param {"animate"|"attr"} verb
     *        'animate' (animates changes) or 'attr' (sets options)
     */
    public drawPoint(
        point: XRangePoint,
        verb: ('animate'|'attr')
    ): void {
        const seriesOpts = this.options,
            renderer = this.chart.renderer,
            type = point.shapeType,
            shapeArgs = point.shapeArgs,
            partShapeArgs = point.partShapeArgs,
            clipRectArgs = point.clipRectArgs,
            pointState = point.state,
            stateOpts = seriesOpts.states?.[pointState || 'normal'] || {},
            pointStateVerb = typeof pointState === 'undefined' ?
                'attr' : verb,
            pointAttr = this.pointAttribs(point, pointState),
            animation = (
                this.chart.options.chart.animation ??
                stateOpts.animation
            );

        let graphic = point.graphic,
            pfOptions = point.partialFill;

        if (
            !point.isNull &&
            point.visible !== false &&
            this.isRowDrawn(point)
        ) {
            const className = point.getClassName();

            // Original graphic
            if (graphic) { // Update
                graphic.rect[verb](shapeArgs);
            } else {
                point.graphic = graphic = renderer.g('point')
                    .add(point.group || this.group);

                graphic.rect = (renderer as any)[type](merge(shapeArgs))
                    .add(graphic);
            }

            graphic.addClass(
                className + (
                    pointState && pointState !== 'select' ?
                        ' highcharts-point-' + pointState :
                        ''
                ),
                true
            );
            graphic.rect.addClass(
                className + ' highcharts-partfill-original',
                true
            );

            // Partial fill graphic
            if (partShapeArgs) {
                if (graphic.partRect) {
                    graphic.partRect[verb](
                        merge(partShapeArgs)
                    );
                    graphic.partialClipRect[verb](
                        merge(clipRectArgs)
                    );

                } else {

                    graphic.partialClipRect = renderer.clipRect(
                        (clipRectArgs as any).x,
                        (clipRectArgs as any).y,
                        (clipRectArgs as any).width,
                        (clipRectArgs as any).height
                    );

                    graphic.partRect =
                        (renderer as any)[type](partShapeArgs)
                            .addClass('highcharts-partfill-overlay')
                            .add(graphic)
                            .clip(graphic.partialClipRect);
                }
            }


            // Presentational
            if (!this.chart.styledMode) {
                graphic
                    .rect[verb](
                        pointAttr,
                        animation
                    )
                    .shadow(seriesOpts.shadow);

                if (partShapeArgs) {
                    // Ensure pfOptions is an object
                    if (!isObject(pfOptions)) {
                        pfOptions = {};
                    }
                    if (isObject(seriesOpts.partialFill)) {
                        pfOptions = merge(
                            seriesOpts.partialFill, pfOptions
                        );
                    }

                    const fill = (
                        pfOptions.fill ||
                        color(pointAttr.fill).brighten(-0.3).get() ||
                        color(point.color || this.color)
                            .brighten(-0.3).get()
                    );

                    pointAttr.fill = fill;
                    graphic
                        .partRect[pointStateVerb](
                            pointAttr,
                            animation
                        )
                        .shadow(seriesOpts.shadow);
                }
            }

        } else if (graphic) {
            point.graphic = graphic.destroy(); // #1269
        }
    }

    /**
     * @internal
     */
    public drawPoints(): void {
        const verb = this.getAnimationVerb();

        // Draw the columns
        for (const point of this.points) {
            this.drawPoint(point, verb);
        }
    }

    /**
     * Returns "animate", or "attr" if the number of points is above the
     * animation limit.
     *
     * @internal
     */
    public getAnimationVerb(): ('animate'|'attr') {
        return (
            this.chart.pointCount < (this.options.animationLimit || 250) ?
                'animate' :
                'attr'
        );
    }

    /**
     * @internal
     */
    public isPointInside(
        point: (XRangePoint|Record<string, number>)
    ): boolean {
        const shapeArgs = point.shapeArgs as SVGAttributes,
            plotX = point.plotX,
            plotY = point.plotY;

        if (!shapeArgs) {
            return super.isPointInside.apply(this, arguments);
        }

        const isInside =
            typeof plotX !== 'undefined' &&
            typeof plotY !== 'undefined' &&
            plotY >= 0 &&
            plotY <= this.yAxis.len &&
            (shapeArgs.x || 0) + (shapeArgs.width || 0) >= 0 &&
            plotX <= this.xAxis.len;

        return isInside;
    }

    /**
     * Whether the point gets a graphic and a data label. When the points don't
     * animate, only the rows overlapping the y axis are drawn.
     *
     * @internal
     */
    public isRowDrawn(point: XRangePoint): boolean {
        const { y = 0, height = 0 } = point.shapeArgs || {};

        return this.getAnimationVerb() === 'animate' ||
            (y + height > 0 && y < this.yAxis.len);
    }

    /*
    // Override to remove stroke from points. For partial fill.
    pointAttribs: function () {
        let series = this,
            retVal = columnType.prototype.pointAttribs
                .apply(series, arguments);

        //retVal['stroke-width'] = 0;
        return retVal;
    }
    //*/

}

/* *
 *
 * Class Properties
 *
 * */

interface XRangeSeries {
    /** @internal */
    pointClass: typeof XRangePoint;
    /** @internal */
    columnMetrics: ColumnMetricsObject;
    /** @internal */
    getExtremesFromAll: boolean;
    /** @internal */
    parallelArrays: Array<string>;
    /** @internal */
    requireSorting: boolean;
    /** @internal */
    type: string;
    /** @internal */
    x2Data: Array<(number|undefined)>;
}

extend(XRangeSeries.prototype, {
    pointClass: XRangePoint,
    pointArrayMap: ['x2', 'y'],
    getExtremesFromAll: true,
    keysAffectYAxis: ['y'],
    parallelArrays: ['x', 'x2', 'y'],
    requireSorting: false,
    type: 'xrange',
    animate: SeriesRegistry.series.prototype.animate,
    autoIncrement: noop,
    buildKDTree: noop
});

/* *
 *
 * Registry
 *
 * */

declare module '../../Core/Series/SeriesType' {
    interface SeriesTypeRegistry {
        xrange: typeof XRangeSeries;
    }
}

SeriesRegistry.registerSeriesType('xrange', XRangeSeries);

/* *
 *
 * Default Export
 *
 * */

export default XRangeSeries;
