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

/* *
 *
 *  Imports
 *
 * */

import type ColumnPoint from '../Column/ColumnPoint';
import type DotPlotPointOptions from './DotPlotPointOptions';
import type DotPlotSeries from './DotPlotSeries';
import type { SymbolKey } from '../../Core/Renderer/SVG/SymbolType';

/* *
 *
 *  Class
 *
 * */

declare class DotPlotPoint extends ColumnPoint {
    /**
     * The symbol the dots of the point were drawn with.
     * @internal
     */
    public dotSymbol?: SymbolKey;
    public options: DotPlotPointOptions;
    /** @internal */
    public series: DotPlotSeries;
}

/* *
 *
 *  Default Export
 *
 * */

export default DotPlotPoint;
