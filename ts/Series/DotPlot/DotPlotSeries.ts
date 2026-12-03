/* *
 *
 *  (c) 2009-2026 Highsoft AS
 *  Author: Torstein Hønsi
 *
 *  Dot plot series type for Highcharts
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

import type DotPlotPoint from './DotPlotPoint';
import type DotPlotSeriesOptions from './DotPlotSeriesOptions';
import type Legend from '../../Core/Legend/Legend';
import type SVGElement from '../../Core/Renderer/SVG/SVGElement';
import type { SymbolKey } from '../../Core/Renderer/SVG/SymbolType';

import DotPlotSeriesDefaults from './DotPlotSeriesDefaults.js';
import ColumnSeries from '../Column/ColumnSeries.js';
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import { extend, isNumber, merge } from '../../Shared/Utilities.js';

/* *
 *
 *  Class
 *
 * */

/**
 * The dot plot series type.
 *
 * @requires modules/dotplot
 *
 * @class
 * @name Highcharts.seriesTypes.dotplot
 *
 * @augments Highcharts.Series
 */
class DotPlotSeries extends ColumnSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    /** @internal */
    public static defaultOptions: DotPlotSeriesOptions = merge(
        ColumnSeries.defaultOptions,
        DotPlotSeriesDefaults
    );

    /* *
     *
     *  Properties
     *
     * */

    public data!: Array<DotPlotPoint>;

    public options!: DotPlotSeriesOptions;

    public points!: Array<DotPlotPoint>;

    /* *
     *
     *  Functions
     *
     * */

    /**
     * Fade the series in, since the vertical scaling of the column
     * animation would squash the symbols.
     * @internal
     */
    public animate(init?: boolean): void {
        const group = this.group;

        if (group) {
            if (init) {
                group.attr({ opacity: 0 });
            } else {
                group.animate({ opacity: 1 }, this.options.animation);
            }
        }
    }

    /**
     * Show the symbol of the dots in the legend, where `rect` goes by
     * the name `rectangle`.
     * @internal
     */
    public drawLegendSymbol(legend: Legend, item: Legend.Item): void {
        const options = this.options,
            userSymbol = options.legendSymbol,
            markerSymbol = options.marker?.symbol as (SymbolKey|undefined),
            symbols = this.chart.renderer.symbols;

        // The legend knows `rect` as `rectangle`, and keeps that shape
        // for symbols it can't draw itself, such as `url(...)`
        options.legendSymbol = userSymbol ?? (
            markerSymbol && markerSymbol !== 'rect' && symbols[markerSymbol] ?
                markerSymbol :
                'rectangle'
        );

        super.drawLegendSymbol(legend, item);

        options.legendSymbol = userSymbol;
    }

    /**
     * The slot count of the whole column. The dots of a stack form one
     * grid, so the first series of the stack decides the count, and
     * with it the dot size, for all of them.
     * @internal
     */
    private stackSlots(): (number|undefined) {
        const series = this;

        if (series.options.stacking) {
            for (const other of series.chart.series) {
                if (
                    other instanceof DotPlotSeries &&
                    other.visible &&
                    other.options.stacking &&
                    other.stackKey === series.stackKey
                ) {
                    return other.options.slotsPerColumn;
                }
            }
        }

        return series.options.slotsPerColumn;
    }

    /**
     * The number of dots that the stacked series below a point fill in
     * the same column, so that the column holds one unbroken grid.
     * Counted from the axis stacks, because `reversedStacks` lets a
     * series sit below one that renders after it.
     * @internal
     */
    private dotsBelow(point: DotPlotPoint): number {
        const series = this;

        if (!series.options.stacking) {
            return 0;
        }

        const key = (point.negative ? '-' : '') + (series.stackKey || ''),
            stack = series.yAxis.stacking?.stacks[key]?.[point.x],
            span = stack?.points[series.index];

        let dots = 0;

        if (stack && span) {
            for (const index of Object.keys(stack.points)) {
                const other = stack.points[index];

                // The stack is also keyed by point name, and only
                // series closer to the threshold are below this one
                if (
                    (/^\d+$/).test(index) &&
                    other.length > 1 &&
                    Math.abs(other[0]) < Math.abs(span[0])
                ) {
                    // A fractional value still fills a whole dot
                    dots += Math.ceil(Math.abs(other[1] - other[0]));
                }
            }
        }

        return dots;
    }

    /** @internal */
    public drawPoints(): void {
        const series = this,
            options = series.options,
            renderer = series.chart.renderer,
            seriesMarkerOptions = options.marker,
            itemPadding = options.itemPadding || 0,
            // As in the column series, animate below the limit only
            updateVerb = series.chart.pointCount <
                (options.animationLimit || 250) ? 'animate' : 'attr',
            columnWidth = this.points[0]?.shapeArgs?.width || 0,
            threshold = series.translatedThreshold,
            // The pixel height of one axis unit, which is one dot
            unitHeight = series.yAxis.transA,
            // A row of n dots is n units tall and the dots are square,
            // so n of them need n² units of width. The largest n that
            // still fits the column is the root of that ratio.
            maxSlots = unitHeight > 0 ?
                Math.max(1, Math.floor(Math.sqrt(columnWidth / unitHeight))) :
                1,
            optionSlots = series.stackSlots(),
            // The option is an upper bound: narrower dots would no
            // longer cover the values their row stands for
            slotsPerColumn = isNumber(optionSlots) ?
                Math.max(1, Math.min(optionSlots, maxSlots)) :
                maxSlots,
            // A row is `slotsPerColumn` units tall, so the dots of a
            // point end where the axis says the point ends. They are
            // square, so the grid is at most as wide as the column
            size = slotsPerColumn * unitHeight,
            // A dot wider than the space the column owns would reach
            // into the next one, so it shrinks inside its row
            dotWidth = Math.min(
                size,
                series.columnMetrics?.paddedWidth || columnWidth
            ),
            axisReversed = !!series.yAxis.reversed;

        for (const point of series.points) {
            const pointMarkerOptions = point.marker || {},
                symbol: SymbolKey = (
                    pointMarkerOptions.symbol ||
                    seriesMarkerOptions?.symbol
                ) as SymbolKey,
                radius =
                    pointMarkerOptions.radius ??
                    seriesMarkerOptions?.radius,
                shapeArgs = point.shapeArgs || {},
                startX = (shapeArgs.x || 0) + (
                    (shapeArgs.width || 0) -
                    slotsPerColumn * dotWidth
                ) / 2,
                positiveYValue = Math.abs(point.y ?? 0),
                shapeY = (shapeArgs.y || 0),
                shapeHeight = (shapeArgs.height || 0),
                base = isNumber(threshold) ?
                    threshold :
                    (point.negative ? shapeY : shapeY + shapeHeight),
                dotsBelow = series.dotsBelow(point),
                // A series picks up in the slot after the last dot
                // below it and fills that row before moving on
                startSlot = dotsBelow % slotsPerColumn,
                offset = Math.floor(dotsBelow / slotsPerColumn) * size,
                // Values grow away from the threshold, which points
                // down the screen on a reversed axis
                growsDown = !!point.negative !== axisReversed;

            let graphics: Array<SVGElement|undefined>,
                x = startX + startSlot * dotWidth,
                y = growsDown ? base + offset : base - offset - size,
                slotColumn = startSlot;

            point.graphics = graphics = point.graphics || [];

            // In styled mode the colors come from CSS on the point group
            const pointAttr = series.chart.styledMode ?
                void 0 :
                series.pointAttribs(
                    point,
                    point.selected ? 'select' : void 0
                );

            if (typeof point.y === 'number') {

                const verb = point.graphic ? updateVerb : 'attr';

                if (!point.graphic) {
                    point.graphic = renderer.g('point').add(series.group);
                }

                // The symbols inherit fill and stroke from the group,
                // so that the states applied to it reach them as well
                if (pointAttr) {
                    point.graphic[verb](pointAttr);
                }
                point.graphic.addClass(point.getClassName(), true);

                for (let val = 0; val < positiveYValue; val++) {
                    const attr = {
                        x: x + dotWidth * itemPadding,
                        y: y + (size - dotWidth) / 2 +
                            dotWidth * itemPadding,
                        width: dotWidth * (1 - 2 * itemPadding),
                        height: dotWidth * (1 - 2 * itemPadding),
                        r: radius
                    };

                    let graphic = graphics[val];

                    // A symbol keeps the shape it was created with
                    if (graphic && graphic.symbolName !== symbol) {
                        graphic = graphic.destroy();
                    }

                    if (graphic) {
                        graphic[updateVerb](attr);
                    } else {
                        graphic = renderer
                            .symbol(symbol)
                            .attr(attr)
                            .add(point.graphic);

                        // The renderer gives symbol paths their own
                        // `fill: none`; dropping it lets them inherit
                        // from the point group
                        graphic.element.removeAttribute('fill');
                    }
                    graphic.isActive = true;
                    graphics[val] = graphic;

                    x += dotWidth;
                    slotColumn++;
                    if (slotColumn >= slotsPerColumn) {
                        slotColumn = 0;
                        x = startX;
                        y = growsDown ? y + size : y - size;
                    }
                }
            }

            // Iterate backwards, so that removing a stale graphic
            // doesn't shift the ones still to be visited
            for (let i = graphics.length - 1; i >= 0; i--) {
                const graphic = graphics[i];
                if (graphic) {
                    if (!graphic.isActive) {
                        graphic.destroy();
                        graphics.splice(i, 1);
                    } else {
                        graphic.isActive = false;
                    }
                }
            }
        }
    }

}

/* *
 *
 *  Class Prototype
 *
 * */

interface DotPlotSeries {
    /** @internal */
    pointClass: typeof DotPlotPoint;
}

extend(DotPlotSeries.prototype, {
    markerAttribs: void 0
});

/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Series/SeriesType' {
    interface SeriesTypeRegistry {
        dotplot: typeof DotPlotSeries;
    }
}

SeriesRegistry.registerSeriesType('dotplot', DotPlotSeries);

/* *
 *
 *  Default Export
 *
 * */

export default DotPlotSeries;
