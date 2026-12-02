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
     * Fade the series in. The column animation, which scales the series
     * group vertically, would squash the round symbols while it runs.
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
     * Show the same symbol in the legend as the one the points are drawn
     * with, unless the user picked a legend symbol explicitly. In the
     * legend the `rect` symbol goes by the name `rectangle`.
     * @internal
     */
    public drawLegendSymbol(legend: Legend, item: Legend.Item): void {
        const options = this.options,
            userSymbol = options.legendSymbol,
            markerSymbol = options.marker?.symbol;

        options.legendSymbol = userSymbol ?? (
            markerSymbol === 'rect' ? 'rectangle' : markerSymbol
        );

        super.drawLegendSymbol(legend, item);

        options.legendSymbol = userSymbol;
    }

    /**
     * The slot count that applies to the whole column. The dots of a
     * stack form one grid, so every series in it has to agree on the
     * number of slots and, through that, on the dot size. The first
     * series of the stack decides for all of them.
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
                    return other.options.slotsPerBar;
                }
            }
        }

        return series.options.slotsPerBar;
    }

    /**
     * The number of dots that the stacked series below a point fill in
     * the same column. The dots of a point take over in the slot right
     * after those, so that the column holds one unbroken grid of dots
     * rather than one grid per series.
     *
     * The dots are counted from the stacks of the axis, which hold the
     * span of every series at this x. The points of the other series
     * can't be used, because a series is translated and rendered before
     * the next one is translated.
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

                // The stack is also keyed by point, and only the series
                // closer to the threshold are below this one
                if (
                    (/^\d+$/).test(index) &&
                    other.length > 1 &&
                    Math.abs(other[0]) < Math.abs(span[0])
                ) {
                    // A fractional value still fills a whole dot, the
                    // same way the point loop rounds it up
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
            // From this many points in the chart the attributes are set
            // instead of animated, as in the column series
            updateVerb = series.chart.pointCount <
                (options.animationLimit || 250) ? 'animate' : 'attr',
            columnWidth = this.points[0]?.shapeArgs?.width || 0,
            threshold = series.translatedThreshold,
            // The pixel height of one value on the axis. A dot stands for
            // one value, so a row of `slotsPerBar` dots is that many
            // units tall.
            unitHeight = series.yAxis.transA,
            // A square dot is `slotsPerBar` units tall and holds a
            // `slotsPerBar` part of the column width. The two are equal,
            // and the dots as large as they can get, when the number of
            // slots is the square root of the ratio between them. More
            // slots than that and the dots no longer fit the column.
            maxSlots = unitHeight > 0 ?
                Math.max(1, Math.floor(Math.sqrt(columnWidth / unitHeight))) :
                1,
            optionSlots = series.stackSlots(),
            // The option is an upper bound. Keeping more slots than fit
            // would make the dots narrower than their own height, so that
            // a row no longer covers the values it stands for.
            slotsPerBar = isNumber(optionSlots) ?
                Math.max(1, Math.min(optionSlots, maxSlots)) :
                maxSlots,
            // A row stands for `slotsPerBar` units, so it is that many
            // units tall and the dots of a point end where the axis says
            // the point ends. The dots are square, so a slot is as wide
            // as the row is tall; the grid is then at most as wide as
            // the column and gets centered in it.
            size = slotsPerBar * unitHeight,
            slotWidth = size;

        for (const point of series.points) {
            const pointMarkerOptions = point.marker || {},
                symbol = (
                    pointMarkerOptions.symbol ||
                    (seriesMarkerOptions as any).symbol
                ),
                radius =
                    pointMarkerOptions.radius ??
                    (seriesMarkerOptions as any).radius,
                shapeArgs = point.shapeArgs || {},
                startX = (shapeArgs.x || 0) + (
                    (shapeArgs.width || 0) -
                    slotsPerBar * slotWidth
                ) / 2,
                positiveYValue = Math.abs(point.y ?? 0),
                shapeY = (shapeArgs.y || 0),
                shapeHeight = (shapeArgs.height || 0),
                // The `rect` symbol fills the slot width, other symbols
                // keep their shape in a square centered in it
                symbolWidth = symbol === 'rect' ? slotWidth : size,
                base = isNumber(threshold) ?
                    threshold :
                    (point.negative ? shapeY : shapeY + shapeHeight),
                dotsBelow = series.dotsBelow(point),
                // The dots of a stack run on in one sequence, so a
                // series starts in the slot after the last dot below it
                // and fills the rest of that row before moving up
                startSlot = dotsBelow % slotsPerBar,
                offset = Math.floor(dotsBelow / slotsPerBar) * size;

            let graphics: Array<SVGElement|undefined>,
                x = startX + startSlot * slotWidth,
                // The rows are stacked tightly from the threshold,
                // continuing above the dots of the series below
                y = point.negative ?
                    base + offset :
                    base - offset - size,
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

                // Fill and stroke are inherited by the symbols from the
                // point group, so that the hover and select states, which
                // are applied to the group, reach them as well
                if (pointAttr) {
                    point.graphic[verb](pointAttr);
                }
                point.graphic.addClass(point.getClassName(), true);

                for (let val = 0; val < positiveYValue; val++) {
                    const attr = {
                        x: x + (slotWidth - symbolWidth) / 2 +
                            symbolWidth * itemPadding,
                        y: y + size * itemPadding,
                        width: symbolWidth * (1 - 2 * itemPadding),
                        height: size * (1 - 2 * itemPadding),
                        r: radius
                    };

                    let graphic = graphics[val];
                    if (graphic) {
                        graphic[updateVerb](attr);
                    } else {
                        graphic = renderer
                            .symbol(symbol)
                            .attr(attr)
                            .add(point.graphic);

                        // Outside styled mode the renderer gives symbol
                        // paths their own `fill: none`. Dropping it lets
                        // them inherit the colors from the point group,
                        // the way they already do in styled mode.
                        graphic.element.removeAttribute('fill');
                    }
                    graphic.isActive = true;
                    graphics[val] = graphic;

                    x += slotWidth;
                    slotColumn++;
                    if (slotColumn >= slotsPerBar) {
                        slotColumn = 0;
                        x = startX;
                        y = point.negative ? y + size : y - size;
                    }
                }
            }

            // Iterate backwards, so that removing a stale graphic doesn't
            // shift the ones that are still to be visited.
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
