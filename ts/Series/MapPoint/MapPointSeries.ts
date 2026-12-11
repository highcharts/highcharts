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

import type MapChart from '../../Core/Chart/MapChart';
import type MapPointPointOptions from './MapPointPointOptions';
import type MapPointSeriesOptions from './MapPointSeriesOptions';
import type { MapBounds } from '../../Maps/MapViewOptions';
import type { ProjectedXY } from '../../Maps/MapViewOptions';
import type SVGPath from '../../Core/Renderer/SVG/SVGPath';
import type SymbolOptions from '../../Core/Renderer/SVG/SymbolOptions';
import type { SymbolFunction } from '../../Core/Renderer/SVG/SymbolType';

import H from '../../Core/Globals.js';
const { noop } = H;
import MapPointPoint from './MapPointPoint.js';
import MapPointSeriesDefaults from './MapPointSeriesDefaults.js';
import MapSeries from '../Map/MapSeries.js';
import ScatterSeries from '../Scatter/ScatterSeries.js';
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import SVGRenderer from '../../Core/Renderer/SVG/SVGRenderer.js';
import '../../Core/Defaults.js';
import '../Scatter/ScatterSeries.js';
import { extend, fireEvent, isNumber } from '../../Shared/Utilities.js';

/* *
 *
 *  Class
 *
 * */

/**
 * @class
 * @name Highcharts.seriesTypes.mappoint
 *
 * @augments Highcharts.Series
 */
class MapPointSeries extends ScatterSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    /** @internal */
    public static defaultOptions: MapPointSeriesOptions = MapPointSeriesDefaults;

    /** @internal */
    public static optionsChain = ['line', 'scatter'];

    /* *
     *
     *  Properties
     *
     * */
    /** @internal */
    public chart!: MapChart;

    public data!: Array<MapPointPoint>;

    public options!: MapPointSeriesOptions;

    public points!: Array<MapPointPoint>;

    /** @internal */
    public clearBounds = MapSeries.prototype.clearBounds;

    /* *
     *
     *  Functions
     *
     * */


    /** @internal */
    public drawDataLabels(): void {
        super.drawDataLabels();

        this.dataLabelsGroups?.forEach((g): void => {
            g?.clip(this.chart.clipRect);
        });
    }

    /**
     * Resolve `lon`, `lat` or `geometry` options and project the resulted
     * coordinates.
     *
     * @internal
     */
    public projectPoint(
        pointOptions: MapPointPointOptions
    ): ProjectedXY|undefined {
        const mapView = this.chart.mapView;
        if (mapView) {
            const { geometry, lon, lat } = pointOptions;
            let coordinates = (
                geometry &&
                geometry.type === 'Point' &&
                geometry.coordinates
            );

            if (isNumber(lon) && isNumber(lat)) {
                coordinates = [lon, lat];
            }

            if (coordinates) {
                return mapView.lonLatToProjectedUnits({
                    lon: coordinates[0],
                    lat: coordinates[1]
                });
            }
        }
    }

    /** @internal */
    public translate(): void {
        const mapView = this.chart.mapView;

        this.generatePoints();

        if (this.getProjectedBounds && this.isDirtyData) {
            delete this.bounds;
            this.getProjectedBounds(); // Added point needs bounds(#16598)
        }

        // Create map based translation
        if (mapView) {
            const mainSvgTransform = mapView.getSVGTransform(),
                { hasCoordinates } = mapView.projection;
            this.points.forEach((p): void => {

                let { x = void 0, y = void 0 } = p;

                // Map points have no size, and `y` is a coordinate or a color
                // value, so rank all data labels equally (#23585)
                p.labelrank = p.options.labelrank ?? 0;
                const svgTransform = (
                    isNumber(p.insetIndex) &&
                    mapView.insets[p.insetIndex].getSVGTransform()
                ) || mainSvgTransform;

                const xy = (
                    this.projectPoint(p.options) ||
                    (
                        p.properties &&
                        this.projectPoint(p.properties)
                    )
                );

                let didBounds;
                if (xy) {
                    x = xy.x;
                    y = xy.y;

                // Map bubbles getting geometry from shape
                } else if (p.bounds) {
                    x = p.bounds.midX;
                    y = p.bounds.midY;
                    if (svgTransform && isNumber(x) && isNumber(y)) {
                        p.plotX = x * svgTransform.scaleX +
                            svgTransform.translateX;
                        p.plotY = y * svgTransform.scaleY +
                            svgTransform.translateY;
                        didBounds = true;
                    }
                }

                if (isNumber(x) && isNumber(y)) {

                    // Establish plotX and plotY
                    if (!didBounds) {
                        const plotCoords = mapView.projectedUnitsToPixels(
                            { x, y }
                        );

                        p.plotX = plotCoords.x;
                        p.plotY = hasCoordinates ?
                            plotCoords.y :
                            this.chart.plotHeight - plotCoords.y;
                    }

                } else {
                    p.y = p.plotX = p.plotY = void 0;
                }

                p.isInside = this.isPointInside(p);

                // Find point zone
                p.zone = this.zones.length ? p.getZone() : void 0;
            });
        }

        fireEvent(this, 'afterTranslate');
    }


}

/* *
 *
 * Extra
 *
 * */

/**
 * The mapmarker symbol
 *
 * @internal
 */
const mapmarker = (
    x: number,
    y: number,
    w: number,
    h: number,
    options?: SymbolOptions
): SVGPath => {
    const isLegendSymbol = options && options.context === 'legend';
    let anchorX: number,
        anchorY: number;

    if (isLegendSymbol) {
        anchorX = x + w / 2;
        anchorY = y + h;

    // Put the pin in the anchor position (dataLabel.shape)
    } else if (
        options &&
        typeof options.anchorX === 'number' &&
        typeof options.anchorY === 'number'
    ) {
        anchorX = options.anchorX;
        anchorY = options.anchorY;

    // Put the pin in the center and shift upwards (point.marker.symbol)
    } else {
        anchorX = x + w / 2;
        anchorY = y + h / 2;
        y -= h;
    }

    const r = isLegendSymbol ? h / 3 : h / 2;
    return [
        ['M', anchorX, anchorY],
        ['C', anchorX, anchorY, anchorX - r, y + r * 1.5, anchorX - r, y + r],
        // A rx ry x-axis-rotation large-arc-flag sweep-flag x y
        ['A', r, r, 1, 1, 1, anchorX + r, y + r],
        ['C', anchorX + r, y + r * 1.5, anchorX, anchorY, anchorX, anchorY],
        ['Z']
    ];
};
declare module '../../Core/Renderer/SVG/SymbolType' {
    interface SymbolTypeRegistry {
        /** @requires Highcharts Maps */
        mapmarker: SymbolFunction;
    }
}
SVGRenderer.prototype.symbols.mapmarker = mapmarker;

/* *
 *
 *  Class Prototype
 *
 * */

interface MapPointSeries {
    /** @internal */
    bounds: MapBounds | undefined;
    /** @internal */
    pointClass: typeof MapPointPoint;
}
extend(MapPointSeries.prototype, {
    type: 'mappoint',
    axisTypes: ['colorAxis'],
    forceDL: true,
    isCartesian: false,
    pointClass: MapPointPoint,
    searchPoint: noop as any,
    useMapGeometry: true // #16534
});

/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Series/SeriesType' {
    interface SeriesTypeRegistry {
        mappoint: typeof MapPointSeries;
    }
}
SeriesRegistry.registerSeriesType('mappoint', MapPointSeries);

/* *
 *
 *  Default Export
 *
 * */

export default MapPointSeries;

/* *
 *
 *  API Options
 *
 * */

''; // Adds doclets above to transpiled file
