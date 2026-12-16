/* *
 *
 *  (c) 2026 Highsoft AS
 *
 *  GPU series: the pass that turns raw columns into the vertex buffer.
 *
 *  License: highcharts.com/license
 *
 * */

'use strict';

import { BLOCK } from './Prelude.js';

/* *
 *
 *  Constants
 *
 * */

/** Lanes per workgroup, one workgroup to a block of rows. */
export const LANES = 64;

/* *
 *
 *  Shader
 *
 * */

/**
 * Walks the rows so the CPU does not have to.
 *
 * The columns arrive as their own bytes. A double takes two `u32`,
 * because WGSL has none, and is reassembled here; an f32 column is read
 * as it stands. Each block of rows is handed its origin, and the pass
 * writes every row as an offset from it.
 *
 * It also reduces the lowest and highest y of each block, which is what
 * the data extremes are read from, and the largest offset it wrote,
 * which is what says whether the origins are tight enough.
 *
 * @internal
 */
function dataShader(wide: boolean): string {
    return `
struct Params {
    count   : u32,
    connect : u32
};

@group(0) @binding(0) var<storage, read>       rawX    : array<u32>;
@group(0) @binding(1) var<storage, read>       rawY    : array<u32>;
@group(0) @binding(2) var<storage, read>       origins : array<vec4f>;
@group(0) @binding(3) var<storage, read_write> outX    : array<f32>;
@group(0) @binding(6) var<storage, read_write> outY    : array<f32>;
@group(0) @binding(4) var<storage, read_write> bounds  : array<vec4f>;
@group(0) @binding(5) var<uniform>             p       : Params;

const BLOCK : u32 = ${BLOCK}u;
const LANES : u32 = ${LANES}u;
const HUGE : f32 = 3.0e38;

${wide ? `/**
 * A double split into two f32 that sum to it. The leading part carries
 * the sign bit and 21 bits of mantissa, which an f32 holds exactly, and
 * the trailing part the remaining 32; scaling by a power of two is
 * exact, so the pair loses nothing a double held.
 *
 * Subtracting two such pairs is what keeps a block offset accurate at a
 * timestamp, where a single f32 would round to the nearest 131072.
 */
fn toPair(lo : u32, hi : u32) -> vec2f {
    let rawExp = i32((hi >> 20u) & 0x7FFu);

    if (rawExp == 0x7FF) {
        // Infinity and NaN alike leave the strip broken. The pattern is
        // built from the incoming bits because a literal NaN is a parse
        // error in WGSL.
        return vec2f(bitcast<f32>(hi | 0x7FC00000u), 0.0);
    }
    if (rawExp == 0) {
        // Zero, and subnormals far below anything a chart plots.
        return vec2f(0.0, 0.0);
    }

    let sign = select(1.0, -1.0, (hi >> 31u) == 1u);
    let scale = exp2(f32(rawExp - 1023));

    return vec2f(
        sign * (1.0 + f32(hi & 0xFFFFFu) / 1048576.0) * scale,
        sign * (f32(lo) / 4503599627370496.0) * scale
    );
}

` : ''}
/** Difference of two split values, which fits an f32 when they are close. */
fn pairDelta(value : vec2f, origin : vec2f) -> f32 {
    return (value.x - origin.x) + (value.y - origin.y);
}

var<workgroup> laneMin : array<f32, LANES>;
var<workgroup> laneMax : array<f32, LANES>;
var<workgroup> laneSpreadX : array<f32, LANES>;
var<workgroup> laneSpreadY : array<f32, LANES>;

@compute @workgroup_size(${LANES})
fn main(
    @builtin(workgroup_id) wg : vec3u,
    @builtin(local_invocation_id) li : vec3u
) {
    let block = wg.x;
    let base = block * BLOCK;
    let lane = li.x;

    var low = HUGE;
    var high = -HUGE;
    var spreadX = 0.0;
    var spreadY = 0.0;

    if (base < p.count) {
        let origin = origins[block];
        let originX = origin.xy;
        let originY = origin.zw;
        let last = min(base + BLOCK, p.count);

        for (var i = base + lane; i < last; i = i + LANES) {
${wide ? `            let x = toPair(rawX[i * 2u], rawX[i * 2u + 1u]);
            let y = toPair(rawY[i * 2u], rawY[i * 2u + 1u]);` :
    `            // Already f32: no reassembly, half the bytes across.
            let x = vec2f(bitcast<f32>(rawX[i]), 0.0);
            let y = vec2f(bitcast<f32>(rawY[i]), 0.0);`}
            let dx = pairDelta(x, originX);
            let dy = pairDelta(y, originY);

            outX[i] = dx;
            outY[i] = dy;

            // A NaN fails every comparison, so it leaves the bounds and
            // the spread untouched, which is what a null should do.
            if (dy == dy) {
                let value = y.x + y.y;

                low = min(low, value);
                high = max(high, value);
                spreadY = max(spreadY, abs(dy));
            }
            if (dx == dx) {
                spreadX = max(spreadX, abs(dx));
            }
        }
    }

    laneMin[lane] = low;
    laneMax[lane] = high;
    laneSpreadX[lane] = spreadX;
    laneSpreadY[lane] = spreadY;
    workgroupBarrier();

    for (var stride = LANES / 2u; stride > 0u; stride = stride >> 1u) {
        if (lane < stride) {
            laneMin[lane] = min(laneMin[lane], laneMin[lane + stride]);
            laneMax[lane] = max(laneMax[lane], laneMax[lane + stride]);
            laneSpreadX[lane] =
                max(laneSpreadX[lane], laneSpreadX[lane + stride]);
            laneSpreadY[lane] =
                max(laneSpreadY[lane], laneSpreadY[lane + stride]);
        }
        workgroupBarrier();
    }

    if (lane == 0u) {
        bounds[block] = vec4f(
            laneMin[0], laneMax[0], laneSpreadX[0], laneSpreadY[0]
        );
    }
}`;
}

/* *
 *
 *  Default Export
 *
 * */

/** @internal */
export default dataShader;
