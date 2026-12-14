/* *
 *
 *  Grid Cell Selection controller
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

import type Cell from '../../Core/Table/Cell';
import type Grid from '../../Core/Grid';
import type { RowId } from '../../Core/Data/DataProvider';
import type {
    CellPosition,
    CellSelection,
    CellSelectionChangeEvent
} from './CellSelectionOptions';

import Globals from '../../Core/Globals.js';
import { fireEvent } from '../../../Shared/Utilities.js';


/* *
 *
 *  Constants
 *
 * */

export const classNames = {
    cellSelected: Globals.classNamePrefix + 'cell-selected',
    columnSelected: Globals.classNamePrefix + 'column-selected',
    cellsSelectable: Globals.classNamePrefix + 'cells-selectable'
} as const;


/* *
 *
 *  Declarations
 *
 * */

/**
 * An end of a range. The row id, once known, locates the row again after
 * sorting or filtering moved it.
 */
interface RangeEnd extends CellPosition {
    rowId?: RowId;
}


/* *
 *
 *  Class
 *
 * */

/**
 * Holds the selected cell range or columns of a Grid.
 *
 * The selection is stored by row and column ids, so it stays on the same data
 * while the Grid is scrolled, sorted or filtered.
 */
class CellSelectionController {

    /* *
     *
     *  Properties
     *
     * */

    /**
     * The Grid the controller belongs to.
     */
    public readonly grid: Grid;

    /**
     * Whether a range is being dragged out with the mouse.
     *
     * @internal
     */
    public dragging = false;

    /**
     * The cell a range starts at.
     */
    private anchor?: RangeEnd;

    /**
     * The cell a range ends at.
     */
    private focus?: RangeEnd;

    /**
     * The current selection.
     */
    private selection?: CellSelection;

    /**
     * The ids of the selected columns, for lookups while rendering.
     */
    private columnIds = new Set<string>();

    /**
     * The ids of the selected rows, for lookups while rendering. Not set when
     * whole columns are selected.
     */
    private rowIds?: Set<RowId>;

    /**
     * Counter identifying the latest range, used to discard a range whose row
     * ids resolved after a later one.
     */
    private gesture = 0;


    /* *
     *
     *  Constructor
     *
     * */

    /**
     * Constructs the cell selection controller.
     *
     * @param grid
     * The Grid the controller belongs to.
     */
    constructor(grid: Grid) {
        this.grid = grid;
    }


    /* *
     *
     *  Methods
     *
     * */

    /**
     * Returns whether cell selection is enabled.
     */
    public isEnabled(): boolean {
        return this.grid.options?.cellSelection?.enabled === true;
    }

    /**
     * Returns the selected cells, or `undefined` when nothing is selected.
     */
    public getSelection(): CellSelection | undefined {
        const selection = this.selection;

        return selection && {
            columns: selection.columns.slice(),
            rows: selection.rows?.slice()
        };
    }

    /**
     * Returns whether a cell is selected.
     *
     * @param rowId
     * The id of the row.
     *
     * @param columnId
     * The id of the column.
     */
    public isCellSelected(rowId: RowId | undefined, columnId: string): boolean {
        return (
            this.columnIds.has(columnId) &&
            (!this.rowIds || (rowId !== void 0 && this.rowIds.has(rowId)))
        );
    }

    /**
     * Returns whether a whole column is selected.
     *
     * @param columnId
     * The id of the column.
     */
    public isColumnSelected(columnId: string): boolean {
        return !this.rowIds && this.columnIds.has(columnId);
    }

    /**
     * Selects the cells between two cells, both included. Columns not bound
     * to data, such as the row selection column, are left out. A single cell
     * is not a selection, so selecting one clears the selection.
     *
     * @param start
     * The cell the range starts at.
     *
     * @param end
     * The cell the range ends at.
     */
    public selectRange(
        start: CellPosition,
        end: CellPosition
    ): Promise<void> {
        return this.select(start, end);
    }

    /**
     * Starts a range at a cell, clearing the current selection.
     *
     * @param position
     * The cell to start at.
     *
     * @internal
     */
    public startRange(position: CellPosition): void {
        void this.select(position, position);
    }

    /**
     * Moves the end of the current range to a cell. Starts a range there when
     * none is selected.
     *
     * @param position
     * The cell to end the range at.
     *
     * @internal
     */
    public extendRange(position: CellPosition): void {
        void this.select(this.anchor || position, position);
    }

    /**
     * Moves the end of the current range by a number of rows and columns.
     *
     * @param from
     * The cell to start from when no range is selected.
     *
     * @param rows
     * The number of rows to move by.
     *
     * @param columns
     * The number of columns to move by.
     *
     * @internal
     */
    public moveRangeEnd(
        from: CellPosition,
        rows: number,
        columns: number
    ): void {
        void this.select(
            this.anchor || from,
            this.anchor && this.focus || from,
            rows,
            columns
        );
    }

    /**
     * Selects the cells between two range ends, after moving the second one
     * by a number of rows and columns. A range end that has a row id is
     * looked up by it, as sorting or filtering may have moved its row since.
     * A start whose row is filtered out starts the range at the end.
     *
     * @param start
     * The range end to start at.
     *
     * @param end
     * The range end to end at.
     *
     * @param rowStep
     * The number of rows to move the end by.
     *
     * @param columnStep
     * The number of columns to move the end by.
     */
    private async select(
        start: RangeEnd,
        end: RangeEnd,
        rowStep: number = 0,
        columnStep: number = 0
    ): Promise<void> {
        const { grid } = this;
        const dp = grid.dataProvider;
        const enabledColumns = grid.enabledColumns || [];
        const gesture = ++this.gesture;
        const getIndex = (rangeEnd: RangeEnd): Promise<number | undefined> =>
            Promise.resolve(
                rangeEnd.rowId === void 0 ?
                    rangeEnd.rowIndex :
                    dp?.getRowIndex(rangeEnd.rowId)
            );

        // Set before resolving, so that a gesture continuing meanwhile
        // extends this range.
        this.anchor = start;
        this.focus = end;

        const [rowCount = 0, endIndex, startIndex] = await Promise.all([
            dp?.getRowCount(),
            getIndex(end),
            getIndex(start)
        ]);

        if (gesture !== this.gesture) {
            return;
        }

        if (endIndex === void 0) {
            this.clear();
            return;
        }

        const clamp = (value: number, max: number): number =>
            Math.max(0, Math.min(value, max));
        const endColumn = clamp(
            enabledColumns.indexOf(end.columnId) + columnStep,
            enabledColumns.length - 1
        );
        const startColumn = startIndex === void 0 ? endColumn : clamp(
            enabledColumns.indexOf(start.columnId),
            enabledColumns.length - 1
        );
        const endRow = clamp(endIndex + rowStep, rowCount - 1);
        const startRow = startIndex === void 0 ?
            endRow :
            clamp(startIndex, rowCount - 1);
        const firstRow = Math.min(startRow, endRow);
        const lastRow = Math.max(startRow, endRow);
        const pending: Array<Promise<RowId | undefined>> = [];

        for (let i = firstRow; i <= lastRow; ++i) {
            pending.push(Promise.resolve(dp?.getRowId(i)));
        }

        const rowIds = await Promise.all(pending);

        if (gesture !== this.gesture) {
            return;
        }

        this.anchor = {
            rowIndex: startRow,
            columnId: enabledColumns[startColumn],
            rowId: rowIds[startRow - firstRow]
        };
        this.focus = {
            rowIndex: endRow,
            columnId: enabledColumns[endColumn],
            rowId: rowIds[endRow - firstRow]
        };

        if (startRow === endRow && startColumn === endColumn) {
            this.apply();
            return;
        }

        const columns = enabledColumns
            .slice(
                Math.min(startColumn, endColumn),
                Math.max(startColumn, endColumn) + 1
            )
            .filter((id): boolean => !!grid.columnPolicy.getColumnSourceId(id));
        const rows = rowIds.filter(
            (rowId): rowId is RowId => rowId !== void 0
        );

        this.apply(columns.length && rows.length ? { columns, rows } : void 0);
    }

    /**
     * Selects whole columns, replacing the current selection.
     *
     * @param columnIds
     * The ids of the columns.
     */
    public selectColumns(columnIds: Array<string>): void {
        const enabledColumns = this.grid.enabledColumns || [];
        const columns = enabledColumns.filter(
            (id): boolean => columnIds.includes(id)
        );

        this.resetRangeEnds();
        this.apply(columns.length ? { columns } : void 0);
    }

    /**
     * Adds a whole column to the selected columns, or removes it when it is
     * selected. A selected cell range is replaced by the column.
     *
     * @param columnId
     * The id of the column.
     */
    public toggleColumn(columnId: string): void {
        if (this.rowIds) {
            this.selectColumns([columnId]);
            return;
        }

        const columns = this.selection?.columns || [];

        this.selectColumns(
            columns.includes(columnId) ?
                columns.filter((id): boolean => id !== columnId) :
                [...columns, columnId]
        );
    }

    /**
     * Forgets where the current range starts and ends.
     */
    private resetRangeEnds(): void {
        ++this.gesture;
        delete this.anchor;
        delete this.focus;
    }

    /**
     * Clears the selection.
     */
    public clear(): void {
        this.resetRangeEnds();
        this.apply();
    }

    /**
     * Sets the selection, updates the rendered cells and fires the
     * `afterCellSelectionChange` event when it changed.
     *
     * @param selection
     * The new selection.
     */
    private apply(selection?: CellSelection): void {
        const previous = this.selection;

        if (
            previous?.columns.join() === selection?.columns.join() &&
            previous?.rows?.join() === selection?.rows?.join() &&
            !previous?.rows === !selection?.rows
        ) {
            return;
        }

        this.selection = selection;
        this.columnIds = new Set(selection?.columns);
        this.rowIds = selection?.rows && new Set(selection.rows);

        this.syncRenderedCells();

        fireEvent(this.grid, 'afterCellSelectionChange', {
            selection: this.getSelection()
        } as CellSelectionChangeEvent);
    }

    /**
     * Applies the selected state to every rendered cell and column header.
     *
     * @internal
     */
    public syncRenderedCells(): void {
        const viewport = this.grid.viewport;

        if (!viewport) {
            return;
        }

        for (const row of viewport.getRenderedRows()) {
            for (const cell of row.cells) {
                this.syncCell(cell, row.id);
            }
        }

        for (const column of viewport.columns) {
            column.header?.htmlElement.classList.toggle(
                classNames.columnSelected,
                this.isColumnSelected(column.id)
            );
        }
    }

    /**
     * Applies the selected state to a rendered cell.
     *
     * @param cell
     * The cell.
     *
     * @param rowId
     * The id of the row the cell shows.
     *
     * @internal
     */
    public syncCell(cell: Cell, rowId?: RowId): void {
        const { column } = cell;

        if (column) {
            cell.htmlElement.classList.toggle(
                classNames.cellSelected,
                this.isCellSelected(rowId, column.id)
            );
        }
    }
}


/* *
 *
 *  Default Export
 *
 * */

export default CellSelectionController;
