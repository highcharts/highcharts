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

/* *
 *
 *  Imports
 *
 * */

import type ColumnSeriesOptions from '../Column/ColumnSeriesOptions';
import type DotPlotPointOptions from './DotPlotPointOptions';
import type { PointShortOptions } from '../../Core/Series/PointOptions';
import type { SeriesStatesOptions } from '../../Core/Series/SeriesOptions';
import type { SymbolKey } from '../../Core/Renderer/SVG/SymbolType';

/* *
 *
 *  Declarations
 *
 * */

/**
 * Dot plot series display each value as a column of dots, where one dot
 * stands for one unit. The dots are laid out along the X and Y axes, which
 * keeps the individual units countable.
 *
 * For items laid out sequentially in a rectangular or circular pattern,
 * without axes, see the
 * [item series](https://api.highcharts.com/highcharts/plotOptions.item).
 *
 * A `dotplot` series. If the [type](#series.dotplot.type) option is not
 * specified, it is inherited from [chart.type](#chart.type).
 *
 * @sample {highcharts} highcharts/demo/dotplot/
 *         Dot plot
 *
 * @sample {highcharts} highcharts/css/dotplot/
 *         Dot plot in styled mode
 *
 * @extends plotOptions.column
 *
 * @extends series,plotOptions.dotplot
 *
 * @since next
 *
 * @product highcharts
 *
 * @excluding borderRadius, nullInteraction, shadow
 *
 * @excluding boostBlending, boostThreshold
 *
 * @requires modules/dotplot
 */
export interface DotPlotSeriesOptions extends ColumnSeriesOptions {

    /**
     * An array of data points for the series, where every point is drawn
     * as a column of dots.
     *
     * @extends series.column.data
     *
     * @product highcharts
     */
    data?: Array<(DotPlotPointOptions|PointShortOptions)>;

    /**
     * The padding between the dots, given in relative size where the size of
     * the dot is 1.
     *
     * @sample {highcharts} highcharts/demo/dotplot/
     *         Dots drawn without padding
     *
     * @default 0.1
     */
    itemPadding?: number;

    /**
     * The marker options for the dots. A dot is one axis unit across, so
     * its size follows the axis rather than the marker options.
     */
    marker?: {

        /**
         * The symbol of the dots. Every dot is drawn in a square slot,
         * which `rect` fills completely while the round and pointed
         * symbols leave its corners empty. The legend symbol follows
         * this option, unless
         * [legendSymbol](https://api.highcharts.com/highcharts/plotOptions.series.legendSymbol)
         * is set.
         *
         * @default 'circle'
         */
        symbol?: SymbolKey;
    };

    /**
     * The maximum number of slots across the width of one column.
     *
     * By default the number follows the width of the column and the
     * scale of the axis, and gives the largest dots that fit.
     * Since one dot is one unit, a row of dots is as tall as the
     * number of units it holds. Where such a row would be wider than
     * the column, fewer slots are used.
     *
     * The series of a stack share the slots of their column, so the
     * number is read from the first series of the stack and applies
     * to every series in that column.
     *
     * The top of a column is drawn as a whole row, so with more than
     * one slot it can reach above the value of the point, by less
     * than the height of one dot.
     *
     * @sample {highcharts} highcharts/plotoptions/dotplot-slotspercolumn/
     *         Dots per row
     *
     * @default undefined
     *
     * @since next
     */
    slotsPerColumn?: number;

    states?: SeriesStatesOptions<DotPlotSeriesOptions>;
}

/* *
 *
 *  Default Export
 *
 * */

export default DotPlotSeriesOptions;
