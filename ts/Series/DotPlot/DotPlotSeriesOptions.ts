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
import type {
    PointMarkerOptions,
    PointShortOptions
} from '../../Core/Series/PointOptions';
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
 * Stacking applies in the `normal` mode. `percent` stacking is left out
 * on purpose: every dot is one unit you can count by eye. For
 * percentages, see the
 * [column](https://api.highcharts.com/highcharts/plotOptions.column),
 * [bar](https://api.highcharts.com/highcharts/plotOptions.bar) or
 * [pie](https://api.highcharts.com/highcharts/plotOptions.pie) series.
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
 * @since next
 *
 * @product highcharts
 *
 * @requires modules/dotplot
 */
/**
 * The marker options of a dot plot series. A dot is one axis unit
 * across, so its size follows the axis rather than the marker options.
 */
export interface DotPlotSeriesMarkerOptions extends PointMarkerOptions {

    /**
     * The symbol of the dots. Every dot is drawn in a square slot,
     * which `rect` fills completely while the round and pointed
     * symbols leave its corners empty. The legend symbol follows
     * this option, unless
     * [legendSymbol](https://api.highcharts.com/highcharts/plotOptions.series.legendSymbol)
     * is set.
     *
     * @sample {highcharts} highcharts/plotoptions/series-marker-symbol/
     *         Predefined, graphic and custom symbols
     *
     * @default 'circle'
     */
    symbol?: SymbolKey;

    /* *
     *
     *  Excluded
     *
     * */

    enabled?: undefined;
    enabledThreshold?: undefined;
    fillColor?: undefined;
    height?: undefined;
    lineColor?: undefined;
    lineWidth?: undefined;
    radius?: undefined;
    states?: undefined;
    width?: undefined;
}

export interface DotPlotSeriesOptions extends ColumnSeriesOptions {

    /**
     * An array of data points for the series. For the `dotplot` series
     * type, points can be given in the following ways:
     *
     * 1. An array of numerical values. In this case, the numerical values
     *    will be interpreted as `y` options. The `x` values will be
     *    automatically calculated, either starting at 0 and incremented by
     *    1, or from `pointStart` and `pointInterval` given in the series
     *    options. If the axis has categories, these will be used. Example:
     *    ```js
     *    data: [0, 5, 3, 5]
     *    ```
     *
     * 2. An array of arrays with 2 values. In this case, the values
     *    correspond to `x,y`. If the first value is a string, it is applied
     *    as the name of the point, and the `x` value is inferred.
     *    ```js
     *    data: [
     *        [0, 6],
     *        [1, 2],
     *        [2, 6]
     *    ]
     *    ```
     *
     * 3. An array of objects with named values. The following snippet shows
     *    only a few settings, see the complete options set below. If the
     *    total number of data points exceeds the series'
     *    [turboThreshold](#series.dotplot.turboThreshold), this option is
     *    not available.
     *    ```js
     *    data: [{
     *        x: 1,
     *        y: 9,
     *        name: "Point2",
     *        color: "#00FF00"
     *    }, {
     *        x: 1,
     *        y: 6,
     *        name: "Point1",
     *        color: "#FF00FF"
     *    }]
     *    ```
     *
     * @sample {highcharts} highcharts/chart/reflow-true/
     *         Numerical values
     *
     * @sample {highcharts} highcharts/series/data-array-of-arrays/
     *         Arrays of numeric x and y
     *
     * @sample {highcharts} highcharts/series/data-array-of-name-value/
     *         Arrays of point.name and y
     *
     * @sample {highcharts} highcharts/series/data-array-of-objects/
     *         Config objects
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
    marker?: DotPlotSeriesMarkerOptions;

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

    /* *
     *
     *  Excluded
     *
     * */

    boostBlending?: undefined;
    boostThreshold?: undefined;
    borderRadius?: undefined;
    nullInteraction?: undefined;
    shadow?: undefined;
}

/* *
 *
 *  Default Export
 *
 * */

export default DotPlotSeriesOptions;
