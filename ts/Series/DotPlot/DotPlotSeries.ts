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

/**
 * @internal
 * @todo
 * - Check update, remove etc.
 * - Custom icons like persons, carts etc. Either as images, font icons or
 *   Highcharts symbols.
 */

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

    /** @internal */
    public drawPoints(): void {
        const series = this,
            options = series.options,
            renderer = series.chart.renderer,
            seriesMarkerOptions = options.marker,
            total = this.points.reduce(
                (acc, point): number => acc + Math.abs(point.y || 0),
                0
            ),
            totalHeight = this.points.reduce(
                (acc, point): number => acc + (point.shapeArgs?.height || 0),
                0
            ),
            itemPadding = options.itemPadding || 0,
            columnWidth = this.points[0]?.shapeArgs?.width || 0;

        let slotsPerBar = options.slotsPerBar,
            slotWidth = columnWidth;

        // Find the suitable number of slots per column
        if (!isNumber(slotsPerBar)) {
            slotsPerBar = 1;
            while (slotsPerBar < total) {
                if (
                    total / slotsPerBar <
                    (totalHeight / slotWidth) * 1.2
                ) {
                    break;
                }
                slotsPerBar++;
                slotWidth = columnWidth / slotsPerBar;
            }
        }

        const height = (totalHeight * slotsPerBar) / total;

        for (const point of series.points) {
            const pointMarkerOptions = point.marker || {},
                symbol = (
                    pointMarkerOptions.symbol ||
                    (seriesMarkerOptions as any).symbol
                ),
                radius =
                    pointMarkerOptions.radius ??
                    (seriesMarkerOptions as any).radius,
                // The `rect` symbol fills the slot width, other symbols
                // sit in a square cell
                width = symbol === 'rect' ? slotWidth : height,
                shapeArgs = point.shapeArgs || {},
                startX = (shapeArgs.x || 0) + (
                    (shapeArgs.width || 0) -
                    slotsPerBar * width
                ) / 2,
                positiveYValue = Math.abs(point.y ?? 0),
                shapeY = (shapeArgs.y || 0),
                shapeHeight = (shapeArgs.height || 0);

            let graphics: Array<SVGElement|undefined>,
                x = startX,
                y = point.negative ? shapeY : shapeY + shapeHeight - height,
                slotColumn = 0;

            point.graphics = graphics = point.graphics || [];

            // In styled mode the colors come from CSS on the point group
            const pointAttr = series.chart.styledMode ?
                void 0 :
                series.pointAttribs(
                    point,
                    point.selected ? 'select' : void 0
                );

            if (typeof point.y === 'number') {

                const verb = point.graphic ? 'animate' : 'attr';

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
                        x: x + width * itemPadding,
                        y: y + height * itemPadding,
                        width: width * (1 - 2 * itemPadding),
                        height: height * (1 - 2 * itemPadding),
                        r: radius
                    };

                    let graphic = graphics[val];
                    if (graphic) {
                        graphic.animate(attr);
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

                    x += width;
                    slotColumn++;
                    if (slotColumn >= slotsPerBar) {
                        slotColumn = 0;
                        x = startX;
                        y = point.negative ? y + height : y - height;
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
