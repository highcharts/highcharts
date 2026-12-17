/* *
 *
 *  Copyright (C) Highsoft AS
 *
 * */

import Lite, * as lite from '@highcharts/grid/grid-lite';
import Pro, * as pro from '@highcharts/grid/grid-pro';

// The native emitter groups the named exports in a destructuring declaration.
// They must retain the same signatures and literals as the default export.
const createLite: typeof Lite.grid = lite.grid;
const createPro: typeof Pro.grid = pro.grid;
const liteGrids: typeof Lite.grids = lite.grids;
const proGrids: typeof Pro.grids = pro.grids;
const product: 'Grid Pro' = pro.product;
const liteVersion: typeof Lite.version = lite.version;
const proVersion: typeof Pro.version = pro.version;

lite.setOptions(Lite.defaultOptions);
pro.setOptions(Pro.defaultOptions);
Lite.setOptions(lite.defaultOptions);
Pro.setOptions(pro.defaultOptions);

// @ts-expect-error Grid creation requires a render target or options.
createLite(42);
// @ts-expect-error Grid creation requires a render target or options.
createPro(42);
