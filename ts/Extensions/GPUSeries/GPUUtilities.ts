/* *
 *
 *  (c) 2026 Highsoft AS
 *
 *  GPU series: helpers with no ties to a chart object.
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

import type {
    DataLabelsFilterOptionsObject
} from '../../Core/Series/DataLabelOptions';

import Color from '../../Core/Color/Color.js';
import H from '../../Core/Globals.js';
const { doc, win } = H;
import { isNumber } from '../../Shared/Utilities.js';

/* *
 *
 *  Constants
 *
 * */

/** Scratch for reading the bytes of a double. @internal */
const splitBytes = new ArrayBuffer(8);

/** @internal */
const splitDouble = new Float64Array(splitBytes);

/** @internal */
const splitWords = new Uint32Array(splitBytes);

/**
 * Resolved color expressions, keyed by color scheme and expression. The same
 * CSS variable resolves differently in light and dark mode.
 * @internal
 */
const colorCache: Record<string, Color.RGBA> = {};

/**
 * A double as the two f32 that sum to it, split the way the data pass
 * splits it: the leading part carries the sign and the top 20 bits of
 * mantissa, the trailing part the remaining 32.
 *
 * Both sides have to divide a value the same way. Rounding to the
 * nearest f32 instead, which is the obvious thing to reach for, puts a
 * different number in the leading part, and the subtraction that is
 * supposed to cancel the two then leaves the difference behind: it was
 * measured at 59 392 ms on a timestamp column.
 *
 * @internal
 */
function splitPair(value: number): [number, number] {
    splitDouble[0] = value;

    const lo = splitWords[0],
        hi = splitWords[1],
        rawExp = (hi >>> 20) & 0x7FF;

    // Zero, subnormals, infinity and NaN: the pass reads these as a
    // whole rather than as a pair.
    if (rawExp === 0 || rawExp === 0x7FF) {
        return [value, 0];
    }

    const sign = (hi >>> 31) ? -1 : 1,
        scale = Math.pow(2, rawExp - 1023);

    return [
        sign * (1 + (hi & 0xFFFFF) / 1048576) * scale,
        sign * (lo / 4503599627370496) * scale
    ];
}

/**
 * Resolve a CSS color expression to RGBA. `Color.parse` handles neither
 * `var()` nor `color-mix()`, so those go through a probe element in the
 * chart container, where the cascade resolves them.
 *
 * @internal
 */
function resolveColor(expression: string, container: HTMLElement): Color.RGBA {
    // `Color.parse` returns NaN components for unresolved input, so the
    // check is numeric rather than a null comparison.
    const direct = Color.parse(expression).rgba;

    if (direct.every(isNumber)) {
        return direct;
    }

    const key = (win.matchMedia?.('(prefers-color-scheme: dark)').matches ?
            'dark' : 'light') + '|' + expression,
        cached = colorCache[key];

    if (cached) {
        return cached;
    }

    // The probe must be an HTML element inside the container; an SVG
    // element in a `<div>` gets no computed style.
    const probe = doc.createElement('div');

    probe.style.cssText =
        'position:absolute;width:0;height:0;visibility:hidden';
    probe.style.color = expression;
    container.appendChild(probe);

    const resolved = Color.parse(win.getComputedStyle(probe).color).rgba;

    probe.remove();

    return (colorCache[key] = resolved.every(isNumber) ?
        resolved :
        [0, 0, 0, 1] as Color.RGBA);
}

const DASH_SLOTS = 8;

/**
 * The runs `SVGElement.dashstyleSetter` would write, before scaling by
 * the stroke width. Empty for a solid stroke, and undefined for a
 * pattern this path cannot hold, which then falls back to SVG.
 *
 * @internal
 */
function dashRuns(style?: string): Array<number> {
    if (!style || style.toLowerCase() === 'solid') {
        return [];
    }

    const runs = style
        .toLowerCase()
        .replace('shortdashdotdot', '3,1,1,1,1,1,')
        .replace('shortdashdot', '3,1,1,1')
        .replace('shortdot', '1,1,')
        .replace('shortdash', '3,1,')
        .replace('longdash', '8,3,')
        .replace(/dot/g, '1,3,')
        .replace('dash', '4,3,')
        .replace(/,$/, '')
        .split(',')
        .map(Number);

    // An odd count repeats with on and off swapped, which the shader does
    // not do, and the uniform holds a fixed number of runs. A pattern
    // outside that is drawn solid, as the option doclet says.
    return (
        runs.length <= DASH_SLOTS &&
        runs.length % 2 === 0 &&
        runs.every((run): boolean => run > 0)
    ) ? runs : [];
}

/**
 * Marker shape as the shader numbers them, or -1 for one it cannot
 * draw, which then falls back to SVG.
 *
 * @internal
 */
function symbolIndex(symbol?: string): number {
    return [
        'circle',
        'square',
        'diamond',
        'triangle',
        'triangle-down'
    ].indexOf(symbol as string);
}

/**
 * How far a mitered outline reaches past the edge of a symbol, as a
 * multiple of half the stroke. The sharpest corner decides it: a right
 * angle on the square and the diamond, and the apex of a triangle at
 * 53 degrees. All stay inside the SVG miter limit of 4.
 *
 * @internal
 */
const SYMBOL_MITER = [1, Math.SQRT2, Math.SQRT2, Math.sqrt(5), Math.sqrt(5)];

/**
 * How many rows of a sorted x column come before `value`, which is also
 * the index of the first row that reaches it. With `orEqual`, rows equal
 * to `value` count as before, so the result is one past the last match.
 *
 * @internal
 */
function rowsBefore(
    xData: Array<number>,
    value: number,
    orEqual?: boolean
): number {
    let low = 0,
        high = xData.length;

    while (low < high) {
        const mid = (low + high) >> 1;

        if (orEqual ? xData[mid] <= value : xData[mid] < value) {
            low = mid + 1;
        } else {
            high = mid;
        }
    }
    return low;
}

/**
 * The comparison of `DataLabel.applyFilter`, against a raw column value
 * rather than a point.
 *
 * @internal
 */
function passes(
    value: unknown,
    filter: DataLabelsFilterOptionsObject
): boolean {
    const v = filter.value;

    switch (filter.operator) {
        case '>': return (value as number) > (v as number);
        case '<': return (value as number) < (v as number);
        case '>=': return (value as number) >= (v as number);
        case '<=': return (value as number) <= (v as number);
        /* eslint-disable eqeqeq */
        case '==': return value == v;
        case '!=': return value != v;
        /* eslint-enable eqeqeq */
        case '===': return value === v;
        case '!==': return value !== v;
        default: return true;
    }
}

/* *
 *
 *  Default Export
 *
 * */

/** @internal */
export {
    DASH_SLOTS,
    splitPair,
    SYMBOL_MITER,
    dashRuns,
    passes,
    resolveColor,
    rowsBefore,
    symbolIndex
};
