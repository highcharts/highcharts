/* *
 *
 *  Highcharts module to hide overlapping data labels.
 *  This module is included in Highcharts.
 *
 *  (c) 2009-2026 Highsoft AS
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

import type BBoxObject from '../Renderer/BBoxObject';
import type Point from '../Series/Point';
import type SVGElement from '../Renderer/SVG/SVGElement';

import { stop } from '../Animation/AnimationUtilities.js';
import Chart from '../Chart/Chart.js';
import GeometryUtilities from '../Geometry/GeometryUtilities.js';
const { pointInPolygon } = GeometryUtilities;
import HTMLElement from '../Renderer/HTML/HTMLElement.js';
import {
    addEvent,
    fireEvent,
    getAlignFactor,
    objectEach
} from '../../Shared/Utilities.js';

/* *
 *
 *  Declarations
 *
 * */

/** @internal */
declare module '../Chart/ChartBase' {
    interface ChartBase {
        hideOverlappingLabels(labels: Array<SVGElement | undefined>): void;
    }
}

/** @internal */
declare module '../Renderer/SVG/SVGElementBase' {
    interface SVGElementBase {
        absoluteBox?: BBoxObject;
    }
}

/* *
 *
 *  Functions
 *
 * */

/**
 * Hide overlapping labels. Labels are moved and faded in and out on zoom to
 * provide a smooth visual impression.
 *
 * @internal
 * @function Highcharts.Chart#hideOverlappingLabels
 * @param {Array<Highcharts.SVGElement>} labels
 *        Rendered data labels
 */
function chartHideOverlappingLabels(
    this: Chart,
    labels: Array<SVGElement | undefined>
): void {
    const chart = this,
        len = labels.length,
        isIntersectRect = (
            box1: BBoxObject,
            box2: BBoxObject
        ): boolean => !(
            box2.x >= box1.x + box1.width ||
            box2.x + box2.width <= box1.x ||
            box2.y >= box1.y + box1.height ||
            box2.y + box2.height <= box1.y
        ),
        isPolygonOverlap = (
            box1Poly: [number, number][],
            box2Poly: [number, number][]
        ): boolean => {
            for (const p of box1Poly) {
                if (pointInPolygon({ x: p[0], y: p[1] }, box2Poly)) {
                    return true;
                }
            }
            return false;
        };

    /**
     * Get the box with its position inside the chart, as opposed to getBBox
     * that only reports the position relative to the parent.
     */
    function getAbsoluteBox(label: SVGElement): (BBoxObject|undefined) {
        if (label && (!label.alignAttr || label.placed)) {
            const padding = label.box ? 0 : (label.padding || 0),
                pos = label.dataLabelPosition?.posAttribs || // #21725
                    label.alignAttr ||
                    {
                        x: label.attr('x'),
                        y: label.attr('y')
                    },
                { height, polygon, width } = label.getBBox(),
                alignOffset = getAlignFactor(label.alignValue) * width;

            label.width = width;
            label.height = height;

            // A rotated HTML label's getBBox polygon is local to its
            // foreignObject. Compare its corners in chart coordinates (#25767).
            if (polygon && label instanceof HTMLElement) {
                const { foreignObject } = label,
                    element = foreignObject.element as SVGForeignObjectElement,
                    matrix = element.getCTM();

                if (matrix) {
                    const text = label.htmlGetBBox(),
                        x = element.x.baseVal.value + text.x,
                        y = element.y.baseVal.value + text.y,
                        right = x + text.width,
                        bottom = y + text.height,
                        // Evaluate the destination during an animated redraw.
                        dx = (pos.x ?? label.x ?? 0) - (label.x ?? 0),
                        dy = (pos.y ?? label.y ?? 0) - (label.y ?? 0),
                        parent = element.parentNode as SVGGraphicsElement,
                        parentMatrix = (dx || dy) && parent.getCTM(),
                        shiftX = parentMatrix ?
                            parentMatrix.a * dx + parentMatrix.c * dy : dx,
                        shiftY = parentMatrix ?
                            parentMatrix.b * dx + parentMatrix.d * dy : dy,
                        corners = [
                            [x, y], [right, y], [right, bottom], [x, bottom]
                        ].map(([x, y]): [number, number] => [
                            matrix.a * x + matrix.c * y + matrix.e + shiftX,
                            matrix.b * x + matrix.d * y + matrix.f + shiftY
                        ]),
                        xs = corners.map(([x]): number => x),
                        ys = corners.map(([, y]): number => y),
                        left = Math.min(...xs),
                        top = Math.min(...ys);

                    return {
                        x: left,
                        y: top,
                        width: Math.max(...xs) - left,
                        height: Math.max(...ys) - top,
                        polygon: corners
                    };
                }
                return;
            }

            return {
                x: pos.x + (
                    label.parentGroup?.translateX || 0
                ) + padding - alignOffset,
                y: pos.y + (
                    label.parentGroup?.translateY || 0
                ) + padding,
                width: width - 2 * padding,
                height: height - 2 * padding,
                polygon
            };
        }
    }

    let label: (SVGElement | undefined),
        label1: (SVGElement | undefined),
        label2: (SVGElement | undefined),
        box1,
        box2,
        isLabelAffected = false;

    for (let i = 0; i < len; i++) {
        label = labels[i];
        if (label) {

            // Mark with initial opacity
            label.oldOpacity = label.opacity;
            label.newOpacity = 1;
            label.absoluteBox = getAbsoluteBox(label);
        }
    }

    // Prevent a situation in a gradually rising slope, that each label will
    // hide the previous one because the previous one always has lower rank.
    labels.sort((a, b): number => (b?.labelrank || 0) - (a?.labelrank || 0));

    // Detect overlapping labels
    for (let i = 0; i < len; ++i) {
        label1 = labels[i];
        box1 = label1 && label1.absoluteBox;

        const box1Poly = box1?.polygon;

        for (let j = i + 1; j < len; ++j) {
            label2 = labels[j];
            box2 = label2 && label2.absoluteBox;

            let toHide = false;

            if (
                box1 &&
                box2 &&
                label1 !== label2 && // #6465, polar chart with connectEnds
                label1?.newOpacity !== 0 &&
                label2?.newOpacity !== 0 &&
                // #15863 dataLabels are no longer hidden by translation
                label1?.visibility !== 'hidden' &&
                label2?.visibility !== 'hidden'
            ) {
                const box2Poly = box2.polygon;

                // If labels have polygons, only evaluate
                // based on polygons
                if (
                    box1Poly &&
                    box2Poly &&
                    box1Poly !== box2Poly
                ) {
                    if (isPolygonOverlap(box1Poly, box2Poly)) {
                        toHide = true;
                    }
                // If there are no polygons, evaluate rectangles colliding
                } else if (isIntersectRect(box1, box2)) {
                    toHide = true;
                }

                if (toHide) {
                    const overlappingLabel = (
                            label1?.labelrank < label2?.labelrank ?
                                label1 :
                                label2
                        ),
                        labelText = overlappingLabel?.text;

                    if (overlappingLabel) {
                        overlappingLabel.newOpacity = 0;
                    }

                    if (labelText?.element.querySelector('textPath')) {
                        labelText.hide();
                    }
                }
            }
        }
    }

    // Hide or show
    for (const label of labels) {
        if (label && hideOrShow(label, chart)) {
            isLabelAffected = true;
        }
    }

    if (isLabelAffected) {
        fireEvent(chart, 'afterHideAllOverlappingLabels');
    }
}

/** @internal */
export function composeOverlappingDataLabels(
    ChartClass: typeof Chart
): void {
    const chartProto = ChartClass.prototype;

    if (!chartProto.hideOverlappingLabels) {
        chartProto.hideOverlappingLabels = chartHideOverlappingLabels;

        addEvent(ChartClass, 'render', onChartRender);
    }

}

/**
 * Hide or show labels based on opacity.
 *
 * @internal
 * @function hideOrShow
 * @param {Highcharts.SVGElement} label
 * The label.
 * @param {Highcharts.Chart} chart
 * The chart that contains the label.
 * @return {boolean}
 * Whether label is affected
 */
function hideOrShow(label: SVGElement, chart: Chart): boolean {
    let isLabelAffected = false;

    if (label) {
        const newOpacity = label.newOpacity,
            isDataLabel = label.hasClass('highcharts-data-label');

        // For tick labels, we need to stop running animations otherwise they
        // may continue to run after we set the new opacity
        if (!isDataLabel) {
            stop(label, 'opacity');
        }

        if (label.oldOpacity !== newOpacity) {

            // Toggle data labels
            if (isDataLabel) {

                // Make sure the label is completely hidden to avoid catching
                // clicks (#4362)
                label[
                    newOpacity ? 'removeClass' : 'addClass'
                ]('highcharts-data-label-hidden');
                isLabelAffected = true;

                // Animate or set the opacity
                label[label.isOld || label.placed ? 'animate' : 'attr'](
                    { opacity: newOpacity },
                    void 0,
                    (): void => {
                        if (!chart.styledMode) {
                            label.css({
                                pointerEvents: newOpacity ? 'auto' : 'none'
                            });
                        }
                    }
                );
                fireEvent(chart, 'afterHideOverlappingLabel');

            // Toggle other labels - tick labels, stack labels
            } else {
                label[label.placed ? 'animate' : 'attr']({
                    opacity: newOpacity
                });
            }

        }
        label.isOld = true;
    }

    return isLabelAffected;
}

/**
 * Collect potential overlapping data labels. Stack labels probably don't need
 * to be considered because they are usually accompanied by data labels that lie
 * inside the columns.
 * @internal
 */
function onChartRender(
    this: Chart
): void {
    const chart = this,
        // Helper function for data labels and stack labels when dynamicly
        // toggling the allowOverlap option
        toggle = (label: SVGElement, allowOverlap?: boolean): void => {
            // Allow overlap, reset opacity and show
            if (allowOverlap) {
                label.oldOpacity = label.opacity;
                label.newOpacity = 1;
                hideOrShow(label, chart);

            // Do not allow overlap
            } else {
                labels.push(label);
            }
        };

    let labels: Array<SVGElement|undefined> = [];

    // Consider external label collectors
    for (const collector of (chart.labelCollectors || [])) {
        labels = labels.concat(collector());
    }

    // Stack labels
    for (const { options, stacking } of (chart.yAxis || [])) {
        objectEach(stacking?.stacks, (stack): void => {
            objectEach(stack, ({ label }): void => {
                if (label) {
                    toggle(
                        label,
                        options.stackLabels?.allowOverlap
                    );
                }
            });
        });
    }

    // Series data labels
    for (const series of (chart.series || [])) {
        if (series.visible && series.hasDataLabels?.()) { // #3866
            const push = (points: Point[]): void => {
                for (const point of points) {
                    if (point.visible) {
                        (point.dataLabels || []).forEach((label): void => {
                            const options = label.options || {};

                            label.labelrank =
                                options.labelrank ??
                                point.labelrank ??
                                Math.abs(
                                    // #4118, #23585
                                    (point as any)[
                                        series.pointValKey || 'y'
                                    ] || 0
                                );

                            // #21725: Sync target positions for generic overlap
                            // checking. During animations (e.g., toggling a
                            // point), DOM positions may overlap. We force
                            // alignAttr to the final target coordinates so
                            // getAbsoluteBox() evaluates the final resting
                            // positions.
                            /*
                            // Commented out because it caused initial overlap
                            // in the highcharts/demo/pie-semi-circle sample.
                            const pos = label.dataLabelPosition?.posAttribs;
                            if (pos) {
                                label.alignAttr = label.alignAttr || {};
                                label.alignAttr.x = pos.x;
                                label.alignAttr.y = pos.y;
                            }
                            */
                            // Allow overlap if the option is explicitly true
                            toggle(label, (
                                // #13449
                                options.allowOverlap ??

                                // Pie labels outside have a separate placement
                                // logic, skip the overlap logic
                                (
                                    series.is('pie') &&
                                    Number(options.distance) > 0
                                )
                            ));
                        });
                    }
                }
            };

            push(series.nodes || []);
            push(series.points);
        }
    }

    this.hideOverlappingLabels(labels);
}
