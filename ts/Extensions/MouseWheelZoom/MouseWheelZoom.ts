/* *
 *
 *  (c) 2023-2026 Highsoft AS
 *  Author: Torstein Hønsi, Askel Eirik Johansson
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

import type Chart from '../../Core/Chart/Chart';
import type Axis from '../../Core/Axis/Axis';
import type GlobalsBase from '../../Core/GlobalsBase';
import type PointerEvent from '../../Core/PointerEvent';
import type MouseWheelZoomOptions from './MouseWheelZoomOptions';
import type DOMElementType from '../../Core/Renderer/DOMElementType';

import H from '../../Core/Globals.js';
import NBU from '../Annotations/NavigationBindingsUtilities.js';
import {
    addEvent,
    clamp,
    defined,
    fireEvent,
    internalClearTimeout,
    isNumber,
    isObject,
    merge
} from '../../Shared/Utilities.js';
const { getAssignedAxis } = NBU;
const isApple = /Mac|iPhone|iPad|iPod/.test(H.userAgent);

/** @internal */
declare module '../../Core/PointerEvent' {
    interface PointerEvent {
        deltaX?: number;
    }
}

/* *
 *
 *  Constants
 *
 * */

const composedClasses: Array<(Function|GlobalsBase)> = [],
    defaultOptions: MouseWheelZoomOptions = {
        enabled: true,
        sensitivity: 1.1,
        showResetButton: false
    };

const wheelTimers = new WeakMap<Chart, number>();
type TransformGeometry = Pick<
    NonNullable<Parameters<Chart['transform']>[0]>,
    'from'|'to'
>;

/* *
 *
 *  Functions
 *
 * */

/** @internal */
const optionsToObject = (
    options?: boolean|MouseWheelZoomOptions
): MouseWheelZoomOptions => {
    if (!isObject(options)) {
        options = {
            enabled: options ?? true
        };
    }
    return merge(defaultOptions, options);
};

/** @internal */
const scheduleDrop = function (chart: Chart): void {
    const wheelTimer = wheelTimers.get(chart);

    if (defined(wheelTimer)) {
        internalClearTimeout(wheelTimer);
    }

    // Some time after the last mousewheel event, run drop. In case any of
    // the affected axes had `startOnTick` or `endOnTick`, they will be
    // re-adjusted now. Timers are per chart so a wheel on another chart
    // does not cancel this one (#25099).
    wheelTimers.set(
        chart,
        setTimeout((): void => {
            chart.pointer?.drop();
            wheelTimers.delete(chart);
        }, 400)
    );
};

/** @internal */
const transformBy = function (
    chart: Chart,
    axes: Array<Axis>,
    options: MouseWheelZoomOptions,
    geometry: TransformGeometry
): boolean {
    const hasTransformed = chart.transform({
        axes,
        ...geometry,
        trigger: 'mousewheel',
        allowResetButton: options.showResetButton
    });

    if (hasTransformed) {
        scheduleDrop(chart);
    }

    return hasTransformed;
};

/** @internal */
const zoomBy = function (
    chart: Chart,
    howMuch: number,
    axes: Array<Axis>,
    mouseX: number,
    mouseY: number,
    options: MouseWheelZoomOptions
): boolean {
    return transformBy(chart, axes, options, {
        // Create imaginary reference and target rectangles around the mouse
        // point that scales up or down with `howMuch`;
        to: {
            x: mouseX - 5,
            y: mouseY - 5,
            // Must use 10 to get passed the limit for too small reference.
            // Below this, the transform will default to a pan.
            width: 10,
            height: 10
        },
        from: {
            x: mouseX - 5 * howMuch,
            y: mouseY - 5 * howMuch,
            width: 10 * howMuch,
            height: 10 * howMuch
        }
    });
};


/** @internal */
const panBy = function (
    chart: Chart,
    howMuch: number,
    allAxes: Array<Axis>,
    options: MouseWheelZoomOptions
): boolean {
    const axes = allAxes.filter((axis): boolean =>
        axis.options.panningEnabled && !axis.options.isInternal
    );

    let hasPanned = false;

    // Fire the `pan` event like a regular pan, so that pan handlers can
    // prepare the axes, for example to allow panning into the overscroll.
    fireEvent(chart, 'pan', {
        originalEvent: { chartX: howMuch, chartY: howMuch },
        mouseWheel: true
    }, (): void => {
        let panX = howMuch;

        // On ordinal axes, the same length spans a different value range
        // depending on gaps in the data. Stop the pan at the edges in pixels,
        // otherwise the transform keeps the value range and zooms out.
        for (const axis of axes) {
            const { dataMin, dataMax, min, max } = axis.getExtremes(),
                offset = axis.minPixelPadding || 0;

            if (axis.horiz && axis.isOrdinal && isNumber(dataMin)) {
                panX = clamp(
                    panX,
                    axis.len - offset -
                        axis.toPixels(Math.max(dataMax, max), true),
                    offset - axis.toPixels(Math.min(dataMin, min), true)
                );
            }
        }

        // Move the imaginary reference point by the wheel delta, without
        // scaling, so that the axes pan.
        hasPanned = transformBy(chart, axes, options, {
            to: { x: panX, y: howMuch }
        });
    });

    return hasPanned;
};

/** @internal */
function onAfterGetContainer(this: Chart): void {
    const wheelZoomOptions = optionsToObject(this.zooming.mouseWheel);

    if (wheelZoomOptions.enabled) {
        addEvent(this.container, 'wheel', (e: PointerEvent): void => {
            e = this.pointer?.normalize(e) || e;

            const { pointer } = this,
                allowZoom = pointer && !pointer.inClass(
                    e.target as DOMElementType,
                    'highcharts-no-mousewheel'
                );

            // Firefox uses e.detail, WebKit and IE uses deltaX, deltaY, deltaZ.
            if (this.isInsidePlot(
                e.chartX - this.plotLeft,
                e.chartY - this.plotTop
            ) && allowZoom) {
                const xAxisCoords = getAssignedAxis(
                        pointer.getCoordinates(e).xAxis
                    ),
                    yAxisCoords = getAssignedAxis(
                        pointer.getCoordinates(e).yAxis
                    ),
                    xAxis = xAxisCoords ? [xAxisCoords.axis] : this.xAxis,
                    yAxis = yAxisCoords ? [yAxisCoords.axis] : this.yAxis;

                const getAxes = (type?: string): Array<Axis> => {
                    switch (type) {
                        case 'x':
                            return xAxis;
                        case 'y':
                            return yAxis;
                        case 'xy':
                            return this.axes;
                        default:
                            return [];
                    }
                };

                const zoomType = wheelZoomOptions.type ?? this.zooming.type,
                    panning = this.options.chart.panning,
                    panningEnabled = isObject(panning) ?
                        panning.enabled : panning,
                    // A panning object decides the panning direction,
                    // otherwise pan in the zooming direction.
                    panType = isObject(panning) ? panning.type : zoomType;
                const panKey = this.options.chart.panKey,
                    panKeyPressed = panKey && e[`${panKey}Key`],
                    // On Apple platforms, holding shift natively moves the
                    // wheel delta from deltaY to deltaX, so swap it back.
                    deltaY = panKeyPressed && panKey === 'shift' && isApple ?
                        e.deltaY || e.deltaX :
                        e.deltaY,
                    wheelSensitivity = wheelZoomOptions.sensitivity || 1.1,
                    delta = e.detail || ((deltaY || 0) / 120);

                if (panKeyPressed && panningEnabled) {
                    // Pan
                    const hasPanned = panBy(
                        this,
                        delta * 15 * wheelSensitivity,
                        getAxes(panType),
                        wheelZoomOptions
                    );

                    // Prevent page scroll
                    if (hasPanned) {
                        e.preventDefault?.();
                    }
                } else {
                    const hasZoomed = zoomBy(
                        this,
                        Math.pow(
                            wheelSensitivity,
                            delta
                        ),
                        getAxes(zoomType),
                        e.chartX,
                        e.chartY,
                        wheelZoomOptions
                    );

                    // Prevent page scroll
                    if (hasZoomed) {
                        e.preventDefault?.();
                    }
                }
            }


        });
    }
}


/** @internal */
function compose(
    ChartClass: typeof Chart
): void {

    if (composedClasses.indexOf(ChartClass) === -1) {
        composedClasses.push(ChartClass);

        addEvent(ChartClass, 'afterGetContainer', onAfterGetContainer);
    }
}

/* *
 *
 *  Default Export
 *
 * */

/** @internal */
const MouseWheelZoomComposition = {
    compose
};

/** @internal */
export default MouseWheelZoomComposition;

/* *
 *
 *  API Options
 *
 * */

/**
 * The mouse wheel zoom is a feature included in Highcharts Stock, but is also
 * available for Highcharts Core as a module. Zooming with the mouse wheel is
 * enabled by default in Highcharts Stock. In Highcharts Core it is enabled if
 * [chart.zooming.type](chart.zooming.type) is set. It can be disabled by
 * setting this option to `false`.
 *
 * When [chart.panning](#chart.panning) is enabled and the
 * [chart.panKey](#chart.panKey) is held, scrolling the mouse wheel pans the
 * chart instead of zooming it.
 *
 * @type      {boolean|object}
 * @since 11.1.0
 * @requires  modules/mouse-wheel-zoom
 * @sample    {highcharts} highcharts/mouse-wheel-zoom/enabled
 *            Enable or disable
 * @sample    {highstock} stock/mouse-wheel-zoom/enabled
 *            Enable or disable
 * @sample    {highcharts} highcharts/mouse-wheel-zoom/mouse-wheel-panning
 *            Mouse wheel panning
 * @sample    {highstock} stock/mouse-wheel-zoom/mouse-wheel-panning
 *            Mouse wheel panning
 * @apioption chart.zooming.mouseWheel
 */

/**
 * Zooming with the mouse wheel can be disabled by setting this option to
 * `false`.
 *
 * @type      {boolean}
 * @default   true
 * @since 11.1.0
 * @requires  modules/mouse-wheel-zoom
 * @apioption chart.zooming.mouseWheel.enabled
 */

/**
 * Adjust the sensitivity of the zoom. Sensitivity of mouse wheel or trackpad
 * scrolling. `1` is no sensitivity, while with `2`, one mouse wheel delta will
 * zoom in `50%`. Also scales the speed of mouse wheel panning.
 *
 * @type      {number}
 * @default   1.1
 * @since 11.1.0
 * @requires  modules/mouse-wheel-zoom
 * @sample    {highcharts} highcharts/mouse-wheel-zoom/sensitivity
 *            Change mouse wheel zoom sensitivity
 * @sample    {highstock} stock/mouse-wheel-zoom/sensitivity
 *            Change mouse wheel zoom sensitivity
 * @apioption chart.zooming.mouseWheel.sensitivity
 */

/**
 * Decides in what dimensions the user can zoom scrolling the wheel. Can be one
 * of `x`, `y` or `xy`. In Highcharts Core, if not specified here, it will
 * inherit the type from [chart.zooming.type](chart.zooming.type). In Highcharts
 * Stock, it defaults to `x`.
 *
 * Note that particularly with mouse wheel in the y direction, the zoom is
 * affected by the default [yAxis.startOnTick](#yAxis.startOnTick) and
 * [endOnTick]((#yAxis.endOnTick)) settings. In order to respect these settings,
 * the zoom level will adjust after the user has stopped zooming. To prevent
 * this, consider setting `startOnTick` and `endOnTick` to `false`.
 *
 * @type      {string}
 * @default   {highcharts} undefined
 * @default   {highstock} x
 * @validvalue ["x", "y", "xy"]
 * @since 11.1.0
 * @requires  modules/mouse-wheel-zoom
 * @apioption chart.zooming.mouseWheel.type
 */

/**
 * Whether to enable the reset zoom button when zooming with the mouse wheel.
 *
 * @type      {boolean}
 * @default   false
 * @since     12.5.0
 * @requires  modules/mouse-wheel-zoom
 * @sample    {highcharts} highcharts/mouse-wheel-zoom/reset-zoom-button
 *            Enable reset zoom button for mouse wheel zooming
 * @sample    {highstock} stock/mouse-wheel-zoom/reset-zoom-button
 *            Enable reset zoom button for mouse wheel zooming
 * @apioption chart.zooming.mouseWheel.showResetButton
 */

(''); // Keeps doclets above in JS file
