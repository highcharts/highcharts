/* *
 *
 *  (c) 2010-2026 Highsoft AS
 *  Author: Hubert Kozik, Kamil Musiałowski
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *
 * */

'use strict';

/* *
 *  Imports
 *
 * */

import type { AnimationStepCallbackFunction } from '../../Core/Animation/AnimationOptions';
import type { MapLonLatObject } from '../../Maps/GeoJSON';
import type PositionObject from '../../Core/Renderer/PositionObject';
import type SVGElement from '../../Core/Renderer/SVG/SVGElement';
import type TiledWebMapSeriesOptions from './TiledWebMapSeriesOptions';
import type MapChart from '../../Core/Chart/MapChart';

import { stop } from '../../Core/Animation/AnimationUtilities.js';
import Fx from '../../Core/Animation/Fx.js';
import H from '../../Core/Globals.js';
const { composed } = H;
import MapSeries from '../Map/MapSeries.js';
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import TilesProviderRegistry from '../../Maps/TilesProviders/TilesProviderRegistry.js';
import TiledWebMapSeriesDefaults from './TiledWebMapSeriesDefaults.js';
import MapView from '../../Maps/MapView.js';
import {
    addEvent,
    defined,
    merge,
    pushUnique
} from '../../Shared/Utilities.js';
import { error } from '../../Core/Utilities.js';

/* *
 *
 *  Declarations
 *
 * */

interface TileItem extends SVGElement {
    posX?: number,
    posY?: number,
    originalURL?: string,
    isActive?: boolean
}

interface TilesItem {
    tiles: Record<string, TileItem>,
    isActive: boolean,
    howManyTiles: number,
    actualTilesCount: number,
    loaded: boolean
}

/* *
 *
 *  Functions
 *
 * */

/** @internal */
function onRecommendMapView(
    this: MapView,
    e: {
        geoBounds: Record<string, number>,
        chart: MapChart
    }
): boolean {
    const { geoBounds, chart } = e,
        twm: TiledWebMapSeriesOptions =
        (chart.options.series || []).filter(
            (s: any): boolean => s.type === 'tiledwebmap'
        )[0];

    if (twm && twm.provider && twm.provider.type && !twm.provider.url) {
        const ProviderDefinition =
            TilesProviderRegistry[twm.provider.type];

        if (!defined(ProviderDefinition)) {
            error(
                'Highcharts warning: Tiles Provider not defined in the ' +
                'Provider Registry.',
                false
            );
        } else {
            const def = new ProviderDefinition(),
                { initialProjectionName: providerProjectionName } = def;

            if (geoBounds) {
                const { x1, y1, x2, y2 } = geoBounds;
                this.recommendedMapView = {
                    projection: {
                        name: providerProjectionName,
                        parallels: [y1, y2],
                        rotation: [-(x1 + x2) / 2]
                    }
                };
            } else {
                this.recommendedMapView = {
                    projection: {
                        name: providerProjectionName
                    },
                    minZoom: 0
                };
            }
            return false;
        }
    }
    return true;
}

/* *
 *
 *  Class
 *
 * */

/**
 * The series type
 *
 * @class
 * @name Highcharts.seriesTypes.tiledwebmap
 *
 * @augments Highcharts.Series
 */
class TiledWebMapSeries extends MapSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    /** @internal */
    public static defaultOptions: TiledWebMapSeriesOptions = merge(
        MapSeries.defaultOptions,
        TiledWebMapSeriesDefaults
    );

    /* *
     *
     *  Static Functions
     *
     * */

    /** @internal */
    public static compose(
        MapViewClass: typeof MapView
    ): void {
        if (pushUnique(composed, 'TiledWebMapSeries')) {
            addEvent(MapViewClass, 'onRecommendMapView', onRecommendMapView);
        }
    }

    /* *
     *
     *  Properties
     *
     * */

    public options!: TiledWebMapSeriesOptions;

    /** @internal */
    public tiles: Record<string, TilesItem> | undefined;

    /** @internal */
    public minZoom: number | undefined;

    /** @internal */
    public maxZoom: number | undefined;

    /** @internal */
    public redrawTiles: boolean = false;

    /** @internal */
    public isAnimating: boolean = false;

    /* *
     *
     *  Functions
     *
     * */

    /**
     * Convert map coordinates in longitude/latitude to tile
     * @internal
     * @param  {Highcharts.MapLonLatObject} lonLat
     *         The map coordinates
     * @return {Highcharts.PositionObject}
     *         Array of x and y positions of the tile
     */
    public lonLatToTile(
        lonLat: MapLonLatObject,
        zoom: number
    ): PositionObject {
        const { lon, lat } = lonLat,
            xTile = Math.floor(
                (lon + 180) / 360 * Math.pow(2, zoom)
            ),
            yTile = Math.floor(
                (
                    1 - Math.log(
                        Math.tan(lat * Math.PI / 180) +
                        1 / Math.cos(lat * Math.PI / 180)
                    ) / Math.PI
                ) /
                2 * Math.pow(2, zoom)
            );
        return { x: xTile, y: yTile };
    }

    /**
     * Convert tile to map coordinates in longitude/latitude
     * @internal
     * @return {Highcharts.MapLonLatObject}
     *         The map coordinates
     */
    public tileToLonLat(
        xTile: number,
        yTile: number,
        zTile: number
    ): MapLonLatObject {
        const lon = xTile / Math.pow(2, zTile) * 360 - 180,
            n = Math.PI - 2 * Math.PI * yTile / Math.pow(2, zTile),
            lat = (
                180 /
                Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)))
            );
        return { lon, lat };
    }

    /** @internal */
    public drawPoints(): void {
        const chart = this.chart,
            mapView = chart.mapView;

        if (!mapView) {
            return;
        }

        const tiles = (this.tiles = this.tiles || {}),
            transformGroups =
                (this.transformGroups = this.transformGroups || []),
            series = this,
            options = this.options,
            { clip, provider } = options,
            { zoom } = mapView,
            lambda = ((
                mapView.projection.options.rotation &&
                    mapView.projection.options.rotation[0]
            ) ?? 0),
            worldSize = 400.979322,
            tileSize = 256,
            duration = chart.renderer.forExport ? 0 : 200,
            animateTiles = (duration: number): void => {
                for (const zoomKey of Object.keys(tiles)) {
                    if (
                        (
                            parseFloat(zoomKey) === (mapView.zoom < 0 ? 0 :
                                Math.floor(mapView.zoom))
                        ) ||
                        (
                            series.minZoom &&
                            (mapView.zoom < 0 ? 0 :
                                Math.floor(mapView.zoom)) < series.minZoom &&
                            parseFloat(zoomKey) === series.minZoom
                        ) ||
                        (
                            series.maxZoom &&
                            (mapView.zoom < 0 ? 0 :
                                Math.floor(mapView.zoom)) > series.maxZoom &&
                            parseFloat(zoomKey) === series.maxZoom
                        )
                    ) {
                        Object
                            .keys(tiles[zoomKey].tiles)
                            .forEach((key, i): void => {
                                tiles[zoomKey].tiles[key].animate({
                                    opacity: 1
                                }, {
                                    duration: duration
                                }, (): void => {
                                    if (
                                        i === Object.keys(tiles[zoomKey].tiles)
                                            .length - 1
                                    ) {
                                        tiles[zoomKey].isActive = true;
                                    }
                                });
                            });
                    } else {
                        Object
                            .keys(tiles[zoomKey].tiles)
                            .forEach((key, i): void => {
                                tiles[zoomKey].tiles[key].animate({
                                    opacity: 0
                                }, {
                                    duration: duration,
                                    defer: duration / 2
                                }, (): void => {
                                    tiles[zoomKey].tiles[key].destroy();
                                    delete tiles[zoomKey].tiles[key];
                                    if (
                                        i === Object.keys(tiles[zoomKey].tiles)
                                            .length - 1
                                    ) {
                                        tiles[zoomKey].isActive = false;
                                        tiles[zoomKey].loaded = false;
                                    }
                                });
                            });
                    }
                }
            };

        let zoomFloor = zoom < 0 ? 0 : Math.floor(zoom),
            maxTile = Math.pow(2, zoomFloor),
            scale = ((tileSize / worldSize) * Math.pow(2, zoom)) /
                ((tileSize / worldSize) * Math.pow(2, zoomFloor)),
            scaledTileSize = scale * 256;

        if (provider && (provider.type || provider.url)) {
            if (provider.type && !provider.url) {
                const ProviderDefinition =
                    TilesProviderRegistry[provider.type];

                if (!defined(ProviderDefinition)) {
                    error(
                        'Highcharts warning: Tiles Provider \'' +
                        provider.type + '\' not defined in the Provider' +
                        'Registry.',
                        false
                    );
                    return;
                }

                const def = new ProviderDefinition(),
                    providerProjection = def.initialProjectionName;
                let theme,
                    subdomain = '';

                if (provider.theme && defined(def.themes[provider.theme])) {
                    theme = def.themes[provider.theme];
                } else {
                    // If nothing set take first theme
                    const firstTheme = Object.keys(def.themes)[0];
                    theme = def.themes[firstTheme];
                    error(
                        'Highcharts warning: The Tiles Provider\'s Theme \'' +
                        provider.theme + '\' is not defined in the Provider ' +
                        'definition - falling back to \'' + firstTheme + '\'.',
                        false
                    );
                }

                if (
                    provider.subdomain &&
                    def.subdomains &&
                    def.subdomains.indexOf(provider.subdomain) !== -1
                ) {
                    subdomain = provider.subdomain;
                } else if (
                    defined(def.subdomains) &&
                    // Do not show warning if no subdomain in URL
                    theme.url.indexOf('{s}') !== -1
                ) {
                    subdomain = ((def.subdomains && def.subdomains[0]) ?? '');
                    error(
                        'Highcharts warning: The Tiles Provider\'s Subdomain ' +
                        '\'' + provider.subdomain + '\' is not defined in ' +
                        'the Provider definition - falling back to \'' +
                        subdomain + '\'.',
                        false
                    );
                }

                if (def.requiresApiKey) {
                    if (provider.apiKey) {
                        theme.url =
                            theme.url.replace('{apikey}', provider.apiKey);
                    } else {
                        error(
                            'Highcharts warning: The Tiles Provider requires ' +
                            'API Key to use tiles, use provider.apiKey to ' +
                            'provide a token.',
                            false
                        );
                        theme.url = theme.url.replace('?apikey={apikey}', '');
                    }
                }

                provider.url = theme.url
                    .replace('{s}', subdomain);

                this.minZoom = theme.minZoom;
                this.maxZoom = theme.maxZoom;

                // Add as credits.text, to prevent changing the default mapText
                const creditsText = (
                    (chart.userOptions.credits &&
                    chart.userOptions.credits.text) ??
                    ('Highcharts.com ' + (theme.credits ?? def.defaultCredits))
                );
                if (chart.credits) {
                    chart.credits.update({
                        text: creditsText
                    });
                } else {
                    chart.addCredits({
                        text: creditsText,
                        style: (chart.options.credits?.style ?? {})
                    });
                }

                if (
                    mapView.projection.options.name !== providerProjection
                ) {
                    error(
                        'Highcharts warning: The set projection is different ' +
                        'than supported by Tiles Provider.',
                        false
                    );
                }
            } else {
                if (!mapView.projection.options.name) {
                    error(
                        'Highcharts warning: The set projection is different ' +
                        'than supported by Tiles Provider.',
                        false
                    );
                }
            }

            // If zoom is smaller/higher than supported by provider
            if (defined(this.minZoom) && zoomFloor < this.minZoom) {
                zoomFloor = this.minZoom;
                maxTile = Math.pow(2, zoomFloor);
                scale = ((tileSize / worldSize) * Math.pow(2, zoom)) /
                    ((tileSize / worldSize) * Math.pow(2, zoomFloor));
                scaledTileSize = scale * 256;
            } else if (defined(this.maxZoom) && zoomFloor > this.maxZoom) {
                zoomFloor = this.maxZoom;
                maxTile = Math.pow(2, zoomFloor);
                scale = ((tileSize / worldSize) * Math.pow(2, zoom)) /
                    ((tileSize / worldSize) * Math.pow(2, zoomFloor));
                scaledTileSize = scale * 256;
            }

            if (mapView.projection && mapView.projection.def) {
                // Always true for tile maps
                mapView.projection.hasCoordinates = true;

                if (!transformGroups[zoomFloor]) {
                    transformGroups[zoomFloor] =
                        chart.renderer.g().add(this.group);
                }

                const replaceVariables = (
                    url: string,
                    x: number,
                    y: number,
                    zoom: number
                ): string => url
                    .replace('{x}', x.toString())
                    .replace('{y}', y.toString())
                    .replace('{zoom}', zoom.toString())
                    .replace('{z}', zoom.toString());

                const addTile = (
                    x: number,
                    y: number,
                    givenZoom: number,
                    translateX: number,
                    translateY: number
                ): void => {
                    const modX = x % maxTile,
                        modY = y % maxTile,
                        tileX = modX < 0 ? modX + maxTile : modX,
                        tileY = modY < 0 ? modY + maxTile : modY;

                    if (!tiles[`${givenZoom}`].tiles[`${x},${y}`]) {
                        if (provider.url) {
                            const url = replaceVariables(
                                provider.url,
                                tileX,
                                tileY,
                                givenZoom
                            );

                            tiles[givenZoom].loaded = false;
                            tiles[`${givenZoom}`].tiles[`${x},${y}`] =
                                chart.renderer.image(
                                    url,
                                    (x * scaledTileSize) - translateX,
                                    (y * scaledTileSize) - translateY,
                                    scaledTileSize,
                                    scaledTileSize
                                )
                                    .attr({
                                        zIndex: 2,
                                        opacity: 0
                                    })
                                    .on('load', function (
                                        this: SVGElement
                                    ): void {
                                        if (provider.onload) {
                                            provider.onload.apply(this);
                                        }
                                        if (
                                            (
                                                givenZoom ===
                                                    (
                                                        mapView.zoom < 0 ? 0 :
                                                            Math.floor(
                                                                mapView.zoom
                                                            )
                                                    )
                                            ) ||
                                            givenZoom === series.minZoom
                                        ) {
                                            tiles[`${givenZoom}`]
                                                .actualTilesCount++;

                                            // If last tile
                                            if (
                                                tiles[`${givenZoom}`]
                                                    .howManyTiles ===
                                                tiles[`${givenZoom}`]
                                                    .actualTilesCount
                                            ) {
                                                tiles[givenZoom].loaded = true;

                                                // Fade-in new tiles if there is
                                                // no other animation
                                                if (!series.isAnimating) {
                                                    series.redrawTiles = false;
                                                    animateTiles(duration);
                                                } else {
                                                    series.redrawTiles = true;
                                                }
                                                tiles[`${givenZoom}`]
                                                    .actualTilesCount = 0;
                                            }
                                        }
                                    })
                                    .add(transformGroups[givenZoom]);

                            tiles[`${givenZoom}`].tiles[`${x},${y}`].posX = x;
                            tiles[`${givenZoom}`].tiles[`${x},${y}`].posY = y;
                            tiles[`${givenZoom}`].tiles[`${x},${y}`]
                                .originalURL = url;
                        }
                    }
                };

                // Calculate topLeft and bottomRight corners without normalize
                const topLeftUnits = mapView.pixelsToProjectedUnits({
                        x: clip ? 0 : -chart.plotLeft,
                        y: clip ? 0 : -chart.plotTop
                    }),
                    topLeftArr = mapView.projection.def.inverse(
                        [topLeftUnits.x, topLeftUnits.y]
                    ),
                    topLeft = {
                        lon: topLeftArr[0] - lambda,
                        lat: topLeftArr[1]
                    },
                    bottomRightUnits = mapView.pixelsToProjectedUnits({
                        x: clip ?
                            chart.plotWidth :
                            chart.chartWidth - chart.plotLeft,
                        y: clip ?
                            chart.plotHeight :
                            chart.chartHeight - chart.plotTop
                    }),
                    bottomRightArr = mapView.projection.def.inverse(
                        [bottomRightUnits.x, bottomRightUnits.y]
                    ),
                    bottomRight = {
                        lon: bottomRightArr[0] - lambda,
                        lat: bottomRightArr[1]
                    };

                // Do not support vertical looping
                if (
                    topLeft.lat > mapView.projection.maxLatitude ||
                    bottomRight.lat < -1 * mapView.projection.maxLatitude
                ) {
                    topLeft.lat = mapView.projection.maxLatitude;
                    bottomRight.lat = -1 * mapView.projection.maxLatitude;
                }

                const startPos = this.lonLatToTile(topLeft, zoomFloor),
                    endPos = this.lonLatToTile(bottomRight, zoomFloor);

                // Calculate group translations based on first loaded tile
                const firstTileLonLat = this.tileToLonLat(
                        startPos.x,
                        startPos.y,
                        zoomFloor
                    ),
                    units = mapView.projection.def.forward([
                        firstTileLonLat.lon + lambda,
                        firstTileLonLat.lat
                    ]),
                    firstTilePx = mapView.projectedUnitsToPixels({
                        x: units[0], y: units[1]
                    }),
                    translateX = (startPos.x * scaledTileSize - firstTilePx.x),
                    translateY = (startPos.y * scaledTileSize - firstTilePx.y);

                if (!tiles[`${zoomFloor}`]) {
                    tiles[`${zoomFloor}`] = {
                        tiles: {},
                        isActive: false,
                        howManyTiles: 0,
                        actualTilesCount: 0,
                        loaded: false
                    };
                }

                tiles[`${zoomFloor}`].howManyTiles =
                    (endPos.x - startPos.x + 1) * (endPos.y - startPos.y + 1);
                tiles[`${zoomFloor}`].actualTilesCount = 0;

                for (let x = startPos.x; x <= endPos.x; x++) {
                    for (let y = startPos.y; y <= endPos.y; y++) {
                        addTile(x, y, zoomFloor, translateX, translateY);
                    }
                }
            }

            for (const zoomKey of Object.keys(tiles)) {
                for (const key of Object.keys(tiles[zoomKey].tiles)) {
                    if (mapView.projection && mapView.projection.def) {
                        const tile = tiles[zoomKey].tiles[key];

                        if (Fx.timers.length > 0) {
                            stop(tile, 'animator');
                        }

                        // Calculate group translations based on first loaded
                        // tile
                        const scale = ((tileSize / worldSize) *
                                Math.pow(2, zoom)) / ((tileSize / worldSize) *
                                Math.pow(2, parseFloat(zoomKey))),
                            scaledTileSize = scale * 256,
                            firstTile = tiles[zoomKey].tiles[Object.keys(
                                tiles[zoomKey].tiles
                            )[0]],
                            { posX, posY } = tile;

                        if (
                            defined(posX) &&
                            defined(posY) &&
                            defined(firstTile.posX) &&
                            defined(firstTile.posY)
                        ) {
                            const firstTileLonLat = this.tileToLonLat(
                                    firstTile.posX,
                                    firstTile.posY,
                                    parseFloat(zoomKey)
                                ),
                                units = mapView.projection.def.forward([
                                    firstTileLonLat.lon + lambda,
                                    firstTileLonLat.lat
                                ]),
                                firstTilePx = mapView.projectedUnitsToPixels({
                                    x: units[0], y: units[1]
                                }),
                                tilesOffsetX =
                                    (firstTile.posX * scaledTileSize) -
                                        firstTilePx.x,
                                tilesOffsetY =
                                    (firstTile.posY * scaledTileSize) -
                                        firstTilePx.y;

                            if (
                                chart.renderer.globalAnimation &&
                                chart.hasRendered
                            ) {
                                const startX = Number(tile.attr('x')),
                                    startY = Number(tile.attr('y')),
                                    startWidth = Number(
                                        tile.attr('width')
                                    ),
                                    startHeight = Number(
                                        tile.attr('height')
                                    );


                                const step: AnimationStepCallbackFunction = (
                                    now,
                                    fx
                                ): void => {
                                    tile.attr({
                                        x: (
                                            startX + (((posX * scaledTileSize) -
                                                tilesOffsetX - startX) * fx.pos)
                                        ),
                                        y: (
                                            startY + (((posY * scaledTileSize) -
                                                tilesOffsetY - startY) * fx.pos)
                                        ),
                                        width: (
                                            startWidth + ((
                                                Math.ceil(scaledTileSize) + 1 -
                                                startWidth) * fx.pos)
                                        ),
                                        height: (
                                            startHeight + ((
                                                Math.ceil(scaledTileSize) + 1 -
                                                startHeight) * fx.pos)
                                        )
                                    });

                                };
                                series.isAnimating = true;
                                tile
                                    .attr({ animator: 0 })
                                    .animate(
                                        { animator: 1 }, { step },
                                        function (): void {
                                            series.isAnimating = false;
                                            // If animate ended after loading
                                            // the tiles
                                            if (series.redrawTiles) {
                                                series.redrawTiles = false;
                                                animateTiles(duration);
                                            }
                                        }
                                    );

                            // When dragging or first rendering,
                            // animation is off
                            } else {
                                // Animate tiles if something broke
                                if (
                                    series.redrawTiles ||
                                    parseFloat(zoomKey) !== zoomFloor ||
                                    (
                                        (
                                            tiles[zoomKey].isActive ||
                                            parseFloat(zoomKey) === zoomFloor
                                        ) &&
                                        Object.keys(tiles[zoomKey].tiles)
                                            .map((key): TileItem =>
                                                tiles[zoomKey].tiles[key]
                                            )
                                            .some((tile): boolean =>
                                                tile.opacity === 0
                                            )
                                    )
                                ) {
                                    series.redrawTiles = false;
                                    animateTiles(duration);
                                }

                                tile.attr({
                                    x: (posX * scaledTileSize) - tilesOffsetX,
                                    y: (posY * scaledTileSize) - tilesOffsetY,
                                    width: Math.ceil(scaledTileSize) + 1,
                                    height: Math.ceil(scaledTileSize) + 1
                                });
                            }
                        }
                    }
                }
            }
        } else {
            error(
                'Highcharts warning: Tiles Provider not defined in the ' +
                'Provider Registry.',
                false
            );
        }
    }

    /** @internal */
    public update(options: TiledWebMapSeriesOptions): void {
        const { transformGroups } = this,
            chart = this.chart,
            mapView = chart.mapView,
            { provider } = options;

        if (transformGroups) {
            transformGroups.forEach((group): void => {
                if (Object.keys(group).length !== 0) {
                    group.destroy();
                }
            });
            this.transformGroups = [];
        }

        if (
            mapView &&
            !defined(chart.userOptions.mapView?.projection) &&
            provider?.type
        ) {
            const ProviderDefinition = TilesProviderRegistry[provider.type];

            if (ProviderDefinition) {
                mapView.update({
                    projection: {
                        name: (new ProviderDefinition()).initialProjectionName
                    }
                }, false);
            }
        }

        super.update.apply(this, arguments);
    }
}

/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Series/SeriesType' {
    interface SeriesTypeRegistry {
        tiledwebmap: typeof TiledWebMapSeries;
    }
}

SeriesRegistry.registerSeriesType('tiledwebmap', TiledWebMapSeries);

/* *
 *
 *  Default Export
 *
 * */

export default TiledWebMapSeries;
