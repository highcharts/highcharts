// SPDX-License-Identifier: LicenseRef-Highcharts
/**
 * @license Highcharts JS v@product.version@ (@product.date@)
 * @module highcharts/modules/gpu-series
 * @requires highcharts
 *
 * GPU series - WebGPU-rendered series types (proof of concept)
 *
 * (c) 2026 Highsoft AS
 *
 * License: www.highcharts.com/license
 *
 * */

'use strict';

import Highcharts from '../../Core/Globals.js';
import GPUSeries from '../../Extensions/GPUSeries/GPUSeries.js';
import '../../Series/GPULine/GPULineSeries.js';
import '../../Series/GPUScatter/GPUScatterSeries.js';

const G: AnyRecord = Highcharts;

G.GPUSeries = GPUSeries;

GPUSeries.compose(G.Pointer);

export default Highcharts;
