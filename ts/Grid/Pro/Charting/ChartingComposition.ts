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
import type { CellSelection } from '../CellSelection/CellSelectionOptions';
import type {
    AfterChartCreateEvent,
    BeforeChartCreateEvent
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
        label: ({ grid, target }): string => {
            const lang = grid.options?.lang?.charting;

            return (
                getMenuSelection(grid, target.column.id, target.cell.row.id) ?
                    lang?.chartSelection :
                    lang?.createChart
            ) || '';
        },
        visible: (context): boolean => isMenuEnabled(context.grid)
    });

    addEvent(GridClass, 'beforeLoad', function (): void {
        this.charting = new Charting(this);
    });
    addEvent(GridClass, 'beforeDestroy', function (): void {
        this.charting?.destroy();
    });
    addEvent(GridClass, 'beforeRenderViewport', function (): void {
        this.charting?.detachHeaderMenus();
    });
    addEvent(HeaderCell, 'afterRender', attachHeaderMenu);
    addEvent(GridClass, 'beforeChartCreate', function (
        this: Grid, e: BeforeChartCreateEvent
    ): void {
        this.options?.events?.beforeChartCreate?.call(this, e);
    });
    addEvent(GridClass, 'afterChartCreate', function (
        this: Grid, e: AfterChartCreateEvent
    ): void {
        this.options?.events?.afterChartCreate?.call(this, e);
    });
    addEvent(GridClass, 'afterRowSelectionChange', function (): void {
        this.charting?.onRowSelectionChange();
    });
    addEvent(TableClass, 'beforeInit', onTableBeforeInit);
    addEvent(TableClass, 'afterInit', function (): void {
        this.grid.charting?.updateLiveCharts();
    });
    // Edits can bypass the table's row update hooks.
    addEvent(TableCellClass, 'afterDataMutation', function (): void {
        this.column.viewport.grid.charting?.scheduleLiveChartsUpdate();
    });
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
 * Return the selection if the target cell or header belongs to it.
 *
 * @param grid
 * The Grid.
 *
 * @param columnId
 * The target column id.
 *
 * @param rowId
 * The target row id, omitted for column headers.
 *
 * @return
 * The matching selection, if any.
 */
function getMenuSelection(
    grid: Grid,
    columnId: string,
    rowId?: RowId
): CellSelection | undefined {
    const { cellSelection } = grid;

    if (rowId !== void 0) {
        return cellSelection?.isCellSelected(rowId, columnId) ?
            cellSelection.getSelection() : void 0;
    }

    const selection = cellSelection?.getSelection();
    return selection?.columns.includes(columnId) ? selection : void 0;
}

/**
 * Return chart types for the selection or target column. Pair numeric columns
 * with the first bound non-numeric column and non-numeric columns with all
 * numeric columns. A cell range takes precedence over selected rows.
 *
 * @param grid
 * The Grid.
 *
 * @param columnId
 * The target column id.
 *
 * @param rowId
 * The target row id, omitted for column headers.
 *
 * @return
 * The menu items in recommendation order.
 */
function getChartTypeItems<T extends MenuTarget>(
    grid: Grid,
    columnId: string,
    rowId?: RowId
): Array<MenuItemOptions<T>> {
    const { charting, viewport } = grid;
    const columnIds = grid.enabledColumns || [];
    const isNumeric = (id: string): boolean =>
        viewport?.getColumn(id)?.dataType === 'number';
    const selection = getMenuSelection(grid, columnId, rowId);
    let columns = selection?.columns || [columnId];

    if (columns.every(isNumeric)) {
        const dimension = columnIds.find(
            (id): boolean => !isNumeric(id) && !!viewport?.getColumn(id)?.data
        );

        if (dimension) {
            columns = [dimension, ...columns];
        }
    } else if (!columns.some(isNumeric)) {
        columns = [...columns, ...columnIds.filter(isNumeric)];
    }

    const rows = selection?.rows ||
        (grid.rowSelection?.getSelectedRowIds().length ? 'selected' : void 0);
    const labels = grid.options?.lang?.charting?.chartTypes;

    return (charting?.getRecommendations(columns, rows) || []).map(
        (type): MenuItemOptions<T> => ({
            label: labels?.[type] || type,
            onClick: (): void => {
                charting?.createChart({ columns, rows, type });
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
                    this.column && getMenuSelection(grid, this.column.id) ?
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
 * Updates the live charts after every update of the table rows, which
 * follows sorting, filtering and changes in the data table.
 */
function onTableBeforeInit(this: Table): void {
    this.afterUpdateRowsHooks.push((): Promise<void> => {
        this.grid.charting?.updateLiveCharts();
        return Promise.resolve();
    });
}


/* *
 *
 *  Default Export
 *
 * */

export default {
    compose
} as const;
