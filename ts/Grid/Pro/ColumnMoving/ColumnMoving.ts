/* *
 *
 *  Grid Pro column moving controller
 *
 *  (c) 2020-2026 Highsoft AS
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *
 *  Authors:
 *  - Dawid Dragula
 *
 * */

'use strict';


/* *
 *
 *  Imports
 *
 * */

import type Grid from '../../Core/Grid';
import type { GroupedHeaderOptions } from '../../Core/Options';


/* *
 *
 *  Declarations
 *
 * */

/**
 * An entry of the `header` option: a column id, or a header group.
 */
type HeaderEntry = GroupedHeaderOptions | string;


/* *
 *
 *  Class
 *
 * */

/**
 * Moves columns within the `header` option, which is what decides the order
 * the columns are rendered in. A column is moved among its siblings, so a
 * column that sits in a header group stays in that group.
 */
class ColumnMoving {

    /* *
     *
     *  Properties
     *
     * */

    /**
     * The grid the columns are moved in.
     */
    public grid: Grid;


    /* *
     *
     *  Constructor
     *
     * */

    /**
     * Constructs the column moving controller.
     *
     * @param grid
     * The grid the columns are moved in.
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
     * Returns whether the user is allowed to move the column. A column that is
     * not movable keeps its position, so it also blocks the columns that would
     * have to pass it.
     *
     * @param columnId
     * The id of the column.
     */
    public isColumnMovable(columnId: string): boolean {
        const { columnPolicy, options } = this.grid;

        return !columnPolicy.isColumnUnbound(columnId) && (
            columnPolicy.getIndividualColumnOptions(columnId)
                ?.moving?.enabled ??
            options?.columnDefaults?.moving?.enabled
        ) === true;
    }

    /**
     * Returns the position of the column among the header entries it can be
     * moved between, or `-1` when the column is not part of the header.
     *
     * @param columnId
     * The id of the column.
     */
    public getColumnPosition(columnId: string): number {
        return this.locate(columnId)?.[1] ?? -1;
    }

    /**
     * Returns whether the column can be moved to the given position.
     *
     * @param columnId
     * The id of the column to move.
     *
     * @param toIndex
     * The position to move the column to, among the header entries it shares
     * its level and group with.
     */
    public canMoveColumn(columnId: string, toIndex: number): boolean {
        const located = this.locate(columnId);
        if (!located) {
            return false;
        }

        const [entries, fromIndex] = located;
        if (
            toIndex === fromIndex ||
            toIndex < 0 ||
            toIndex >= entries.length
        ) {
            return false;
        }

        // The column and everything it passes have to be movable, because a
        // move shifts all of them.
        const step = toIndex > fromIndex ? 1 : -1;
        for (let i = fromIndex; i !== toIndex + step; i += step) {
            if (!this.isEntryMovable(entries[i])) {
                return false;
            }
        }

        return true;
    }

    /**
     * Moves the column to the given position and re-renders the viewport. Does
     * nothing when the move is not allowed.
     *
     * @param columnId
     * The id of the column to move.
     *
     * @param toIndex
     * The position to move the column to, among the header entries it shares
     * its level and group with.
     */
    public async moveColumn(
        columnId: string,
        toIndex: number
    ): Promise<void> {
        if (!this.canMoveColumn(columnId, toIndex)) {
            return;
        }

        this.materializeHeader();

        const located = this.locate(columnId);
        if (!located) {
            return;
        }

        const [entries, fromIndex] = located;
        entries.splice(toIndex, 0, entries.splice(fromIndex, 1)[0]);

        await this.grid.renderViewport();
    }

    /**
     * Returns the header entries the column order is read from: the user's own
     * `header` option, or the order the columns would be materialized in while
     * the option is not set yet. Not `options.header`, which a feature may have
     * added a column of its own to.
     */
    private getHeader(): HeaderEntry[] {
        return this.grid.userOptions.header || this.getUserColumnIds();
    }

    /**
     * Makes sure the `header` option holds the column order, so that a move
     * has something to write to. A grid without the option takes its order
     * from the data source, which the user cannot reorder.
     */
    private materializeHeader(): void {
        const { grid } = this;
        const header = grid.userOptions.header ||
            (grid.userOptions.header = this.getUserColumnIds());

        // The move has to land in the array the user options hold, so that
        // `getOptions()` and the next `update()` see it. A feature that adds
        // its own column to `options.header` puts it back on the next render.
        if (grid.options) {
            grid.options.header = header;
        }
    }

    /**
     * Returns the rendered columns the user knows about, in the order they are
     * rendered in.
     */
    private getUserColumnIds(): string[] {
        return (this.grid.enabledColumns || []).filter(
            (columnId): boolean => this.isUserColumn(columnId)
        );
    }

    /**
     * Whether the column is one the user knows about. A column a feature made
     * up, such as the row selection checkbox, is not: it adds itself to the
     * rendered columns again on every render, and its reserved id has no place
     * in the user's options.
     *
     * @param columnId
     * The id of the column.
     */
    private isUserColumn(columnId: string): boolean {
        return !this.grid.columnPolicy.isColumnUnbound(columnId) ||
            !!this.grid.userOptions.columns?.some(
                (column): boolean => column.id === columnId
            );
    }

    /**
     * Finds the column in the header structure and returns the entries it is
     * part of, together with its position among them.
     *
     * @param columnId
     * The id of the column to find.
     *
     * @param entries
     * The header entries to search through.
     */
    private locate(
        columnId: string,
        entries: HeaderEntry[] = this.getHeader()
    ): [HeaderEntry[], number] | undefined {
        for (let i = 0, iEnd = entries.length; i < iEnd; ++i) {
            const entry = entries[i];

            if (
                entry === columnId ||
                (typeof entry !== 'string' && entry.columnId === columnId)
            ) {
                return [entries, i];
            }

            const children = typeof entry === 'string' ? void 0 : entry.columns;
            const found = children && this.locate(columnId, children);
            if (found) {
                return found;
            }
        }
    }

    /**
     * Returns whether a header entry may change its position. A group may,
     * when every column it holds may.
     *
     * @param entry
     * The header entry to check.
     */
    private isEntryMovable(entry: HeaderEntry): boolean {
        const columnIds = this.grid.getColumnIds([entry], false);

        return columnIds.length > 0 && columnIds.every(
            (columnId): boolean => this.isColumnMovable(columnId)
        );
    }
}


/* *
 *
 *  Default Export
 *
 * */

export default ColumnMoving;
