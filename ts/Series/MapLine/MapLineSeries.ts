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

import type MapLinePoint from './MapLinePoint.js';
import type MapLineSeriesOptions from './MapLineSeriesOptions';
import type { StatesOptionsKey } from '../../Core/Series/StatesOptions';
import type SVGAttributes from '../../Core/Renderer/SVG/SVGAttributes';

import MapLineSeriesDefaults from './MapLineSeriesDefaults.js';
import MapSeries from '../Map/MapSeries.js';
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import { extend } from '../../Shared/Utilities.js';

/* *
 *
 *  Class
 *
 * */

/**
 * @class
 * @name Highcharts.seriesTypes.mapline
 *
 * @augments Highcharts.Series
 */
class MapLineSeries extends MapSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    /** @internal */
    public static defaultOptions: MapLineSeriesOptions = MapLineSeriesDefaults;

    /** @internal */
    public static optionsChain = ['line', 'scatter', 'map'];

    /* *
     *
     *  Properties
     *
     * */

    public data!: Array<MapLinePoint>;

    public options!: MapLineSeriesOptions;

    public points!: Array<MapLinePoint>;

    /* *
     *
     *  Functions
     *
     * */

    /**
     * Get presentational attributes
     * @internal
     * @function Highcharts.seriesTypes.mapline#pointAttribs
     */
    public pointAttribs(
        point: MapLinePoint,
        state: StatesOptionsKey
    ): SVGAttributes {
        const attr = super.pointAttribs(point, state);

        // The difference from a map series is that the stroke takes the
        // point color
        attr.fill = this.options.fillColor;

        return attr;
    }

}

/* *
 *
 *  Class Prototype
 *
 * */

interface MapLineSeries {
    /** @internal */
    colorProp: 'stroke';
    pointClass: typeof MapLinePoint;
}
extend(MapLineSeries.prototype, {

    type: 'mapline',

    colorProp: 'stroke',

    pointAttrToOptions: {
        'stroke': 'color',
        'stroke-width': 'lineWidth'
    }

});

/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Series/SeriesType' {
    interface SeriesTypeRegistry {
        mapline: typeof MapLineSeries;
    }
}
SeriesRegistry.registerSeriesType('mapline', MapLineSeries);

/* *
 *
 *  Default Export
 *
 * */

export default MapLineSeries;
