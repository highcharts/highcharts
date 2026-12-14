/* *
 *
 *  Grid Cell Selection options
 *
 *  (c) 2020-2026 Highsoft AS
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *
 *  Authors:
 *  - Markus Barstad
 *
 * */

'use strict';


/* *
 *
 *  Imports
 *
 * */

import type Grid from '../../Core/Grid';
import type CellSelectionController from './CellSelectionController';
import type { GridEvent } from '../../Core/GridUtils';
import type { RowId } from '../../Core/Data/DataProvider';


/* *
 *
 *  Declarations
 *
 * */

/**
 * Options for selecting cell ranges and columns.
 *
 * @sample grid-pro/studies/create-chart Charts from selected cells
 */
export interface CellSelectionOptions {
    /**
     * Whether users can select cell ranges and columns.
     *
     * A range is selected by dragging across cells, `Shift`-clicking a cell
     * or pressing `Shift` with the arrow keys. A column is added to, or
     * removed from, the selection by clicking its header with `Command` on
     * macOS, `Control` elsewhere. A plain click on a cell or `Escape` clears
     * the selection.
     *
     * Row selection also selects a range on `Shift`-click. Set its `trigger`
     * to `checkbox` to keep the two apart.
     *
     * @default false
     */
    enabled?: boolean;
}

/**
 * The selected cells: the columns, and the rows within them.
 */
export interface CellSelection {
    /**
     * The ids of the selected columns, in the order the Grid presents them.
     */
    columns: Array<string>;

    /**
     * The ids of the selected rows, in the order the Grid presented them when
     * they were selected. Not set when whole columns are selected.
     */
    rows?: Array<RowId>;
}

/**
 * A cell position, by the row index in the presentation table and the column
 * id.
 */
export interface CellPosition {
    /**
     * The index of the row, after sorting and filtering.
     */
    rowIndex: number;

    /**
     * The id of the column.
     */
    columnId: string;
}

/**
 * Payload of the `afterCellSelectionChange` event.
 */
export interface CellSelectionChangeEvent extends GridEvent<Grid> {
    /**
     * The new selection, or `undefined` when it was cleared.
     */
    selection?: CellSelection;
}


/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Options' {
    interface Options {
        /**
         * Options for selecting cell ranges and columns.
         */
        cellSelection?: CellSelectionOptions;
    }
}

declare module '../GridEvents' {
    interface GridEvents {
        /**
         * Callback function to be called after the selected cells changed.
         */
        afterCellSelectionChange?: (
            this: Grid,
            e: CellSelectionChangeEvent
        ) => void;
    }
}

declare module '../../Core/Grid' {
    export default interface Grid {
        cellSelection?: CellSelectionController;
    }
}
