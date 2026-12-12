/* *
 *
 *  (c) 2010-2026 Highsoft AS
 *  Author: Torstein Hønsi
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

import type ColumnRangeSeriesOptions from './ColumnRangeSeriesOptions';
import type RadialAxis from '../../Core/Axis/RadialAxis';
import type SVGAttributes from '../../Core/Renderer/SVG/SVGAttributes';

import ColumnRangePoint from './ColumnRangePoint.js';
import ColumnRangeSeriesDefaults from './ColumnRangeSeriesDefaults.js';
import AreaRangeSeries from '../AreaRange/AreaRangeSeries.js';
import ColumnSeries from '../Column/ColumnSeries.js';
import H from '../../Core/Globals.js';
const { noop } = H;
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import {
    addEvent,
    clamp,
    extend,
    isNumber,
    merge
} from '../../Shared/Utilities.js';
import { SeriesTypePlotOptions, SeriesTypeOptions } from '../../Core/Series/SeriesType';
import { DeepPartial } from '../../Shared/Types';

/* *
 *
 *  Class
 *
 * */

/**
 * The ColumnRangeSeries class
 *
 * @class
 * @name Highcharts.seriesTypes.columnrange
 *
 * @augments Highcharts.Series
 */

class ColumnRangeSeries extends AreaRangeSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    /** @internal */
    public static defaultOptions: ColumnRangeSeriesOptions =
        ColumnRangeSeriesDefaults as ColumnRangeSeriesOptions;

    /** @internal */
    public static optionsChain = ['column', 'line', 'area', 'arearange'];

    /* *
     *
     *  Properties
     *
     * */

    /* *
     *
     *  Functions
     *
     * */

    /**
     * Column range has a non-linear options inheritance chain.
     * @internal
     */
    public getInheritedOptions(
        plotOptions: DeepPartial<SeriesTypePlotOptions>
    ): SeriesTypeOptions {
        return merge(
            plotOptions.series,
            plotOptions.column,
            plotOptions.area,
            plotOptions.arearange,
            plotOptions.columnrange
        ) as SeriesTypeOptions;
    }

    /** @internal */
    public setOptions(): ColumnRangeSeriesOptions {
        // #14359 Prevent side-effect from stacking.
        merge(true, arguments[0], { stacking: void 0 });
        return AreaRangeSeries.prototype.setOptions.apply(this, arguments);
    }


    // Overrides from modules that may be loaded after this module
    // @todo move to compositions

    /** @internal */
    public translate(): void {
        return ColumnSeries.prototype.translate.apply(this);
    }

    // Public crispCol(): BBoxObject {
    //     return ColumnSeries.prototype.crispCol.apply(this, arguments as any);
    // }
    // public drawPoints(): void {
    //     return ColumnSeries.prototype.drawPoints.apply(
    //         this, arguments as any
    //     );
    // }
    // public drawTracker(): void {
    //     return ColumnSeries.prototype.drawTracker.apply(
    //         this, arguments as any
    //     );
    // }
    // public getColumnMetrics(): ColumnMetricsObject {
    //     return ColumnSeries.prototype.getColumnMetrics.apply(
    //         this, arguments as any
    //     );
    // }
    /** @internal */
    public pointAttribs(): SVGAttributes {
        return ColumnSeries.prototype.pointAttribs.apply(
            this,
            arguments as any
        );
    }
    // Public adjustForMissingColumns(): number {
    //     return ColumnSeries.prototype.adjustForMissingColumns.apply(
    //         this, arguments
    //     );
    // }
    // public animate(): void {
    //     return ColumnSeries.prototype.animate.apply(this, arguments as any);
    // }
    /** @internal */
    public translate3dPoints(): void {
        return ColumnSeries.prototype.translate3dPoints.apply(
            this,
            arguments as any
        );
    }
    /** @internal */
    public translate3dShapes(): void {
        return ColumnSeries.prototype.translate3dShapes.apply(
            this,
            arguments as any
        );
    }

    /**
     * Translate data points from raw values x and y to plotX and plotY
     * @internal
     */
    public afterColumnTranslate(): void {
        const yAxis = this.yAxis,
            xAxis = this.xAxis,
            startAngleRad = (xAxis as RadialAxis.AxisComposition).startAngleRad,
            chart = this.chart,
            isRadial = this.xAxis.isRadial,
            safeDistance = Math.max(chart.chartWidth, chart.chartHeight) + 999;

        let height: number,
            heightDifference: number,
            start: number,
            y: number;

        // eslint-disable-next-line valid-jsdoc
        /**
         * Don't draw too far outside plot area (#6835)
         * @internal
         */
        function safeBounds(pixelPos: number): number {
            return clamp(pixelPos, -safeDistance, safeDistance);
        }

        // Set plotLow and plotHigh
        this.points.forEach((point): void => {
            const shapeArgs = point.shapeArgs || {},
                minPointLength = this.options.minPointLength,
                plotY = point.plotY,
                plotHigh = yAxis.translate(
                    point.high, 0 as any, 1 as any, 0 as any, 1 as any
                );

            if (isNumber(plotHigh) && isNumber(plotY)) {
                point.plotHigh = safeBounds(plotHigh);
                point.plotLow = safeBounds(plotY);

                // Adjust shape
                y = point.plotHigh;
                height =
                    ((point as any).rectPlotY ?? point.plotY) -
                    point.plotHigh;

                // Adjust for minPointLength
                if (Math.abs(height) < (minPointLength as any)) {
                    heightDifference = ((minPointLength as any) - height);
                    height += heightDifference;
                    y -= heightDifference / 2;

                // Adjust for negative ranges or reversed Y axis (#1457)
                } else if (height < 0) {
                    height *= -1;
                    y -= height;
                }

                if (isRadial && this.polar) {

                    start = point.barX + startAngleRad;
                    point.shapeType = 'arc';
                    point.shapeArgs = this.polar.arc(
                        y + height,
                        y,
                        start,
                        start + (point.pointWidth || 0)
                    );
                } else {

                    shapeArgs.height = height;
                    shapeArgs.y = y;
                    const { x = 0, width = 0 } = shapeArgs;
                    // #17912, aligning column range points
                    // merge if shapeArgs contains more properties e.g. for 3d
                    point.shapeArgs = merge(
                        point.shapeArgs,
                        this.crispCol(x, y, width, height)
                    );

                    point.tooltipPos = chart.inverted ?
                        [
                            yAxis.len + yAxis.pos - chart.plotLeft - y -
                                height / 2,
                            xAxis.len + xAxis.pos - chart.plotTop - x -
                                width / 2,
                            height
                        ] : [
                            xAxis.left - chart.plotLeft + x + width / 2,
                            yAxis.pos - chart.plotTop + y + height / 2,
                            height
                        ]; // Don't inherit from column tooltip position - #3372
                }
            }
        });
    }
}

addEvent(ColumnRangeSeries, 'afterColumnTranslate', function (): void {
    ColumnRangeSeries.prototype.afterColumnTranslate.apply(this);
}, { order: 5 });

/* *
 *
 *  Class Prototype
 *
 * */

/** @internal */
interface ColumnRangeSeries {
    options: ColumnRangeSeriesOptions;
    /** @internal */
    pointClass: typeof ColumnRangePoint;
    points: Array<ColumnRangePoint>;
    /** @internal */
    adjustForMissingColumns:
        typeof ColumnSeries.prototype.adjustForMissingColumns;
    /** @internal */
    animate: typeof ColumnSeries.prototype.animate,
    /** @internal */
    crispCol: typeof ColumnSeries.prototype.crispCol;
    /** @internal */
    drawPoints: typeof ColumnSeries.prototype.drawPoints,
    /** @internal */
    getColumnMetrics: typeof ColumnSeries.prototype.getColumnMetrics;
}
extend(ColumnRangeSeries.prototype, {
    directTouch: true,
    pointClass: ColumnRangePoint,
    trackerGroups: ['group', 'dataLabelsGroup'],
    adjustForMissingColumns: ColumnSeries.prototype.adjustForMissingColumns,
    animate: ColumnSeries.prototype.animate,
    crispCol: ColumnSeries.prototype.crispCol,
    drawGraph: noop,
    drawPoints: ColumnSeries.prototype.drawPoints,
    getSymbol: noop,
    drawTracker: ColumnSeries.prototype.drawTracker,
    getColumnMetrics: ColumnSeries.prototype.getColumnMetrics
});

/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Series/SeriesType' {
    interface SeriesTypeRegistry {
        columnrange: typeof ColumnRangeSeries;
    }
}

SeriesRegistry.registerSeriesType('columnrange', ColumnRangeSeries);

/* *
 *
 *  Default Export
 *
 * */

export default ColumnRangeSeries;
