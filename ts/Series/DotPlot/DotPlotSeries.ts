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
            markerSymbol = options.marker?.symbol,
            symbols = this.chart.renderer.symbols;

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
                    other.reserveSpace() &&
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
     * The number of dots that the stacked series below a point fill in the
     * same column. Counted from the axis stacks, because `reversedStacks`
     * lets a series sit below one that renders after it.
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
            // The stack keeps the entries of series that have stopped
            // reserving space, so the chart decides what still counts. A
            // series below this one starts closer to the threshold.
            for (const other of series.chart.series) {
                const otherSpan = other.reserveSpace() &&
                    stack.points[other.index];

                if (otherSpan && Math.abs(otherSpan[0]) < Math.abs(span[0])) {
                    // A fractional value still fills a whole dot
                    dots += Math.ceil(Math.abs(otherSpan[1] - otherSpan[0]));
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
            updateVerb = series.chart.pointCount <
                (options.animationLimit || 250) ? 'animate' : 'attr',
            columnWidth = this.points[0]?.shapeArgs?.width || 0,
            base = series.translatedThreshold || 0,
            unitHeight = series.yAxis.transA,
            // One dot is one axis unit, so a row of n dots is n units tall.
            // The dots are square, so n of them need n² units of width, and
            // the largest row that fits the column is the root of that ratio
            maxSlots = unitHeight > 0 ?
                Math.max(1, Math.floor(Math.sqrt(columnWidth / unitHeight))) :
                1,
            optionSlots = series.stackSlots(),
            slotsPerColumn = isNumber(optionSlots) ?
                Math.max(1, Math.min(optionSlots, maxSlots)) :
                maxSlots,
            size = slotsPerColumn * unitHeight,
            // A dot wider than the space the column owns would reach into
            // the next one, so it shrinks inside its row
            dotWidth = Math.min(
                size,
                series.columnMetrics?.paddedWidth || columnWidth
            ),
            dotPadding = dotWidth * itemPadding,
            dotSize = dotWidth - 2 * dotPadding,
            rowOffset = (size - dotWidth) / 2 + dotPadding,
            axisReversed = !!series.yAxis.reversed;

        for (const point of series.points) {
            const pointMarkerOptions = point.marker || {},
                symbol: SymbolKey = (
                    pointMarkerOptions.symbol ||
                    seriesMarkerOptions?.symbol
                ) as SymbolKey,
                shapeArgs = point.shapeArgs || {},
                startX = (shapeArgs.x || 0) + (
                    (shapeArgs.width || 0) -
                    slotsPerColumn * dotWidth
                ) / 2,
                positiveYValue = Math.abs(point.y ?? 0),
                dotsBelow = series.dotsBelow(point),
                startSlot = dotsBelow % slotsPerColumn,
                offset = Math.floor(dotsBelow / slotsPerColumn) * size,
                growsDown = !!point.negative !== axisReversed;

            let graphics: Array<SVGElement|undefined>,
                x = startX + startSlot * dotWidth,
                y = growsDown ? base + offset : base - offset - size,
                slotColumn = startSlot;

            point.graphics = graphics = point.graphics || [];

            // The renderer leaves `symbolName` unset for image symbols
            if (point.dotSymbol !== symbol) {
                point.dotSymbol = symbol;
                for (const graphic of graphics) {
                    graphic?.destroy();
                }
                graphics.length = 0;
            }

            if (typeof point.y === 'number') {

                const verb = point.graphic ? updateVerb : 'attr',
                    pointAttr = series.chart.styledMode ?
                        void 0 :
                        series.pointAttribs(
                            point,
                            point.selected ? 'select' : void 0
                        );

                if (!point.graphic) {
                    point.graphic = renderer.g('point').add(series.group);
                }

                if (pointAttr) {
                    point.graphic[verb](pointAttr);
                }
                point.graphic.addClass(point.getClassName(), true);

                for (let val = 0; val < positiveYValue; val++) {
                    const attr = {
                        x: x + dotPadding,
                        y: y + rowOffset,
                        width: dotSize,
                        height: dotSize
                    };

                    let graphic = graphics[val];

                    if (graphic) {
                        graphic[updateVerb](attr);
                    } else {
                        graphic = renderer
                            .symbol(symbol)
                            .attr(attr)
                            .add(point.graphic);

                        // The renderer gives symbol paths their own
                        // `fill: none`; dropping it lets them inherit from
                        // the point group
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

            // Iterate backwards, so that removing a stale graphic doesn't
            // shift the ones still to be visited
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
