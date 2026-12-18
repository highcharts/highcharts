/* *
 *
 *  (c) 2026 Highsoft AS
 *
 *  GPU series: WebGPU renderer for series types.
 *
 *  License: highcharts.com/license
 *
 * */

'use strict';

/* *
 *
 *  Imports
 *
 * */

import type GPULineSeries from '../../Series/GPULine/GPULineSeries';
import type Point from '../../Core/Series/Point';
import type Pointer from '../../Core/Pointer';
import type PointerEvent from '../../Core/PointerEvent';
import type Series from '../../Core/Series/Series';

import GPUContext from './GPUContext.js';
import H from '../../Core/Globals.js';
const { composed } = H;
import { pushUnique, wrap } from '../../Shared/Utilities.js';

/* *
 *
 *  Functions
 *
 * */

/**
 * Wire the parts that do not belong to a single series. Everything else
 * lives on the GPU series types themselves.
 *
 * @internal
 */
function compose(PointerClass: typeof Pointer): void {

    if (!pushUnique(composed, 'GPUSeries')) {
        return;
    }

    void GPUContext.init();

    // A shared tooltip gathers the other series by scanning their points,
    // which the GPU path empties. Cross-series, so not a series method.
    wrap(PointerClass.prototype, 'getHoverData', function (
        this: Pointer,
        proceed: Function,
        existingHoverPoint: (Point|undefined),
        existingHoverSeries: (Series|undefined),
        series: Array<Series>,
        isDirectTouch?: boolean,
        shared?: boolean,
        e?: PointerEvent
    ): Pointer.HoverDataObject {
        const data = proceed.call(
                this, existingHoverPoint, existingHoverSeries, series,
                isDirectTouch, shared, e
            ),
            hoverPoint = data.hoverPoint;

        if (!shared || !hoverPoint || data.hoverSeries?.noSharedTooltip) {
            return data;
        }

        const points = data.hoverPoints.slice();

        for (const s of series) {
            const gpu = (s as GPULineSeries).gpu;

            if (
                !gpu ||
                !s.visible ||
                s.noSharedTooltip ||
                s.options.enableMouseTracking === false ||
                points.some((p: Point): boolean => p.series === s)
            ) {
                continue;
            }

            const point = gpu.pointAtX(hoverPoint.x);

            if (point) {
                points.push(point);
            }
        }

        // The tooltip lists them in the order the chart holds them.
        data.hoverPoints = points.sort((a: Point, b: Point): number =>
            series.indexOf(a.series) - series.indexOf(b.series)
        );

        return data;
    });
}

/* *
 *
 *  Default Export
 *
 * */

/** @internal */
const GPUSeries = {
    compose,
    GPUContext
};

/** @internal */
export default GPUSeries;
