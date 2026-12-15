/* *
 *
 *  Grid Charting composition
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
import type {
    CellMenuTarget,
    ElementMenuTarget,
    MenuTarget
} from '../../Core/ContextMenu/ContextMenuTarget';
import type { MenuItemOptions } from '../../Core/ContextMenu/ContextMenuOptions';
import type { RowId } from '../../Core/Data/DataProvider';
import type Table from '../../Core/Table/Table';
import type TableCell from '../../Core/Table/Body/TableCell';
import type {
    AfterChartCreateEvent,
    BeforeChartCreateEvent,
    CreateChartOptions
} from './ChartingOptions';

import Charting from './Charting.js';
import { defaultOptions } from '../../Core/Defaults.js';
import Globals from '../../Core/Globals.js';
import HeaderCell from '../../Core/Table/Header/HeaderCell.js';
import { registerMenuItem } from '../../Core/ContextMenu/ContextMenuRegistry.js';
import { addEvent, merge, pushUnique } from '../../../Shared/Utilities.js';


/* *
 *
 *  Composition
 *
 * */

/**
 * Extends the Grid with creating charts from its data.
 *
 * @param GridClass
 * The Grid class to extend.
 *
 * @param TableClass
 * The Table class, whose row updates update the live charts.
 *
 * @param TableCellClass
 * The TableCell class, whose edits update the live charts.
 */
export function compose(
    GridClass: typeof Grid,
    TableClass: typeof Table,
    TableCellClass: typeof TableCell
): void {
    if (!pushUnique(Globals.composed, 'Charting')) {
        return;
    }

    merge(true, defaultOptions, {
        charting: Charting.defaultOptions,
        lang: {
            charting: {
                chartColumn: 'Chart this column',
                chartSelection: 'Chart selection',
                chartTypes: {
                    area: 'Area chart',
                    bar: 'Bar chart',
                    bubble: 'Bubble chart',
                    column: 'Column chart',
                    line: 'Line chart',
                    pie: 'Pie chart',
                    scatter: 'Scatter chart',
                    stackedColumn: 'Stacked column chart'
                },
                closeChart: 'Close chart',
                createChart: 'Create chart'
            }
        },
        rendering: {
            icons: {
                chart: {
                    width: 16,
                    height: 16,
                    viewBox: '0 0 24 24',
                    children: [{
                        d: 'M3 3v18h18M8 17v-5m5 5V8m5 9v-9',
                        'stroke-width': 2
                    }]
                }
            }
        }
    });

    registerMenuItem<CellMenuTarget>('createChart', {
        defaultIn: ['cell'],
        icon: 'chart',
        items: (context): Array<MenuItemOptions<CellMenuTarget>> =>
            getChartTypeItems(
                context.grid,
                context.target.column.id,
                context.target.cell.row.id
            ),
        label: (context): string => {
            const { grid, target } = context;
            const lang = grid.options?.lang?.charting;

            return (
                isInSelection(grid, target.column.id, target.cell.row.id) ?
                    lang?.chartSelection :
                    lang?.createChart
            ) || '';
        },
        targets: ['cell'],
        visible: (context): boolean => isMenuEnabled(context.grid)
    });

    addEvent(GridClass, 'beforeLoad', initCharting);
    addEvent(GridClass, 'beforeDestroy', destroyCharting);
    addEvent(GridClass, 'beforeRenderViewport', detachHeaderMenus);
    addEvent(HeaderCell, 'afterRender', attachHeaderMenu);
    addEvent(GridClass, 'beforeChartCreate', onBeforeChartCreate);
    addEvent(GridClass, 'afterChartCreate', onAfterChartCreate);
    addEvent(GridClass, 'afterRowSelectionChange', onRowSelectionChange);
    addEvent(TableClass, 'beforeInit', onTableBeforeInit);
    addEvent(TableClass, 'afterInit', updateLiveCharts);
    addEvent(TableCellClass, 'afterDataMutation', onCellAfterDataMutation);
}

/**
 * Returns whether the context menus offer charts.
 *
 * @param grid
 * The Grid.
 *
 * @return
 * Whether `charting.enabled` is set and Highcharts is loaded.
 */
function isMenuEnabled(grid: Grid): boolean {
    return !!grid.options?.charting?.enabled && !!Charting.H;
}

/**
 * Returns whether a context menu opened on a cell or column header charts the
 * selected cells: when the cell, or the column, is part of them.
 *
 * @param grid
 * The Grid.
 *
 * @param columnId
 * The id of the column the menu was opened on.
 *
 * @param rowId
 * The id of the row the menu was opened on. Not set for column headers.
 *
 * @return
 * Whether the menu charts the selection.
 */
function isInSelection(
    grid: Grid,
    columnId: string,
    rowId?: RowId
): boolean {
    const cellSelection = grid.cellSelection;
    const selection = cellSelection?.getSelection();

    return !!selection && (
        rowId === void 0 ?
            selection.columns.includes(columnId) :
            !!cellSelection?.isCellSelected(rowId, columnId)
    );
}

/**
 * Returns what a context menu opened on a cell or column header charts.
 *
 * When the cell or column is part of the selected cells, the selection is
 * charted, otherwise the column. Columns holding only numbers get the first
 * non-numeric column as their dimension, and columns holding no numbers get
 * every numeric column. Unless a cell range is selected, the selected rows
 * are charted if any, otherwise all rows.
 *
 * @param grid
 * The Grid.
 *
 * @param columnId
 * The id of the column the menu was opened on.
 *
 * @param rowId
 * The id of the row the menu was opened on. Not set for column headers.
 *
 * @return
 * The columns and rows to chart.
 */
function getMenuChartData(
    grid: Grid,
    columnId: string,
    rowId?: RowId
): CreateChartOptions {
    const columnIds = grid.enabledColumns || [];
    const isNumeric = (id: string): boolean =>
        grid.viewport?.getColumn(id)?.dataType === 'number';
    const selection = isInSelection(grid, columnId, rowId) ?
        grid.cellSelection?.getSelection() :
        void 0;
    const selectedRows = grid.rowSelection?.getSelectedRowIds();
    let columns = selection ? selection.columns : [columnId];

    if (columns.every(isNumeric)) {
        // Skips columns not bound to data, like the row selection column.
        const dimension = columnIds.find(
            (id): boolean => !isNumeric(id) &&
                !!grid.viewport?.getColumn(id)?.data
        );

        if (dimension) {
            columns = [dimension, ...columns];
        }
    } else if (!columns.some(isNumeric)) {
        columns = [...columns, ...columnIds.filter(isNumeric)];
    }

    return {
        columns,
        // A cell range charts its own rows, while ticked rows are followed.
        rows: selection?.rows ||
            (selectedRows?.length ? 'selected' : void 0)
    };
}

/**
 * Returns the menu items creating a chart from a column, one per recommended
 * chart type, best match first.
 *
 * @param grid
 * The Grid.
 *
 * @param columnId
 * The id of the column the menu was opened on.
 *
 * @param rowId
 * The id of the row the menu was opened on. Not set for column headers.
 *
 * @return
 * The menu items, empty when no chart type fits.
 */
function getChartTypeItems<T extends MenuTarget>(
    grid: Grid,
    columnId: string,
    rowId?: RowId
): Array<MenuItemOptions<T>> {
    const { charting } = grid;
    const data = getMenuChartData(grid, columnId, rowId);
    const labels = grid.options?.lang?.charting?.chartTypes;

    return (charting?.getRecommendations(data.columns, data.rows) || []).map(
        (type): MenuItemOptions<T> => ({
            label: labels?.[type] || type,
            onClick: (): void => {
                charting?.createChart({ ...data, type });
            }
        })
    );
}

/**
 * Gives the header cell of a column a context menu charting the column, once
 * per header cell.
 */
function attachHeaderMenu(this: HeaderCell): void {
    const grid = this.row.viewport.grid;
    const charting = grid.charting;

    if (
        !charting ||
        !this.column ||
        charting.headerMenus.has(this) ||
        !isMenuEnabled(grid)
    ) {
        return;
    }

    charting.headerMenus.set(this, grid.contextMenu.attach(this.htmlElement, {
        items: [{
            icon: 'chart',
            label: (): string => {
                const lang = grid.options?.lang?.charting;

                return (
                    this.column && isInSelection(grid, this.column.id) ?
                        lang?.chartSelection :
                        lang?.chartColumn
                ) || '';
            },
            // Read when the menu opens, as the cell may show another column
            // by then.
            items: (): Array<MenuItemOptions<ElementMenuTarget>> => (
                this.column ? getChartTypeItems(grid, this.column.id) : []
            )
        }]
    }));
}

/**
 * Detaches the context menus of the column headers before the viewport is
 * rendered again with new header cells.
 */
function detachHeaderMenus(this: Grid): void {
    this.charting?.detachHeaderMenus();
}

/**
 * Creates the charting controller of the Grid.
 */
function initCharting(this: Grid): void {
    this.charting = new Charting(this);
}

/**
 * Destroys the charting controller of the Grid.
 */
function destroyCharting(this: Grid): void {
    this.charting?.destroy();
}

/**
 * Updates the live charts after every update of the table rows, which
 * follows sorting, filtering and changes in the data table.
 */
function onTableBeforeInit(this: Table): void {
    this.afterUpdateRowsHooks.push((): Promise<void> => {
        this.grid.charting?.updateLiveCharts();
        return Promise.resolve();
    });
}

/**
 * Updates the live charts that follow the row selection.
 */
function onRowSelectionChange(this: Grid): void {
    this.charting?.onRowSelectionChange();
}

/**
 * Updates the live charts when the table is rendered anew, such as after
 * `grid.update()`.
 */
function updateLiveCharts(this: Table): void {
    this.grid.charting?.updateLiveCharts();
}

/**
 * Updates the live charts after a cell edit, which does not update the table
 * rows when the Grid is neither sorted nor filtered.
 */
function onCellAfterDataMutation(this: TableCell): void {
    this.column.viewport.grid.charting?.scheduleLiveChartsUpdate();
}

/**
 * Calls the `beforeChartCreate` event callback from the options.
 *
 * @param e
 * The event payload.
 */
function onBeforeChartCreate(this: Grid, e: BeforeChartCreateEvent): void {
    this.options?.events?.beforeChartCreate?.call(this, e);
}

/**
 * Calls the `afterChartCreate` event callback from the options.
 *
 * @param e
 * The event payload.
 */
function onAfterChartCreate(this: Grid, e: AfterChartCreateEvent): void {
    this.options?.events?.afterChartCreate?.call(this, e);
}


/* *
 *
 *  Default Export
 *
 * */

export default {
    compose
} as const;
