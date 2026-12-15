/* *
 *
 *  Grid Cell Selection composition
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
import type HeaderCell from '../../Core/Table/Header/HeaderCell';
import type Table from '../../Core/Table/Table';
import type { CellPosition, CellSelectionChangeEvent } from './CellSelectionOptions';
import type { GridEvent } from '../../Core/GridUtils';

import CellSelectionController, {
    classNames
} from './CellSelectionController.js';
import { defaultOptions } from '../../Core/Defaults.js';
import TableCell from '../../Core/Table/Body/TableCell.js';
import Globals, { isMac } from '../../Core/Globals.js';
import { addEvent, merge, pushUnique } from '../../../Shared/Utilities.js';


/* *
 *
 *  Constants
 *
 * */

/**
 * Elements that own their own mouse behaviour, so pressing them must not
 * start a range.
 */
const interactiveSelector = 'input, select, button, a, textarea';

/**
 * The rows and columns each arrow key moves the end of a range by.
 */
const arrowKeys: Record<string, [number, number]> = {
    ArrowDown: [1, 0],
    ArrowUp: [-1, 0],
    ArrowLeft: [0, -1],
    ArrowRight: [0, 1]
};

/**
 * The header elements already listening for column selection clicks.
 */
const headerElements = new WeakSet<HTMLElement>();


/* *
 *
 *  Composition
 *
 * */

/**
 * Extends the Grid with selecting cell ranges and columns.
 *
 * @param GridClass
 * The Grid class to extend.
 *
 * @param TableClass
 * The Table class to extend.
 *
 * @param TableCellClass
 * The TableCell class to extend.
 *
 * @param HeaderCellClass
 * The HeaderCell class to extend.
 */
export function compose(
    GridClass: typeof Grid,
    TableClass: typeof Table,
    TableCellClass: typeof TableCell,
    HeaderCellClass: typeof HeaderCell
): void {
    if (!pushUnique(Globals.composed, 'CellSelection')) {
        return;
    }

    merge(true, defaultOptions, {
        cellSelection: {
            enabled: false
        }
    });

    addEvent(GridClass, 'beforeLoad', initCellSelection);
    addEvent(GridClass, 'afterCellSelectionChange', onSelectionChange);
    addEvent(TableClass, 'afterInit', initTable);
    addEvent(TableCellClass, 'mouseDown', onCellMouseDown);
    addEvent(TableCellClass, 'mouseOver', onCellMouseOver);
    addEvent(TableCellClass, 'afterRender', onCellRender);
    addEvent(HeaderCellClass, 'afterRender', onHeaderRender);
}

/**
 * Returns the position of a cell, or `undefined` for cells that cannot be
 * part of a range: cells of mirror rows in pinned sections, which carry their
 * section index instead of the presentation index.
 *
 * @param cell
 * The cell.
 *
 * @return
 * The cell position.
 */
function getPosition(cell: TableCell): CellPosition | undefined {
    const row = cell.row;

    if ((row as { bodySectionId?: string }).bodySectionId !== void 0) {
        return;
    }

    return {
        rowIndex: row.index,
        columnId: cell.column.id
    };
}

/**
 * Returns the cell selection controller of a cell's Grid, if cell selection
 * is enabled.
 *
 * @param cell
 * The cell.
 *
 * @return
 * The controller.
 */
function getController(
    cell: TableCell | HeaderCell
): CellSelectionController | undefined {
    const controller = cell.row.viewport.grid.cellSelection;

    return controller?.isEnabled() ? controller : void 0;
}

/**
 * Creates the cell selection controller of the Grid.
 */
function initCellSelection(this: Grid): void {
    this.cellSelection = new CellSelectionController(this);
}

/**
 * Calls the `afterCellSelectionChange` event callback from the options.
 *
 * @param e
 * The event payload.
 */
function onSelectionChange(this: Grid, e: CellSelectionChangeEvent): void {
    this.options?.events?.afterCellSelectionChange?.call(this, e);
}

/**
 * Keeps the browser from selecting text while a range is dragged out, and
 * listens for the keys changing the selection.
 *
 * The keys are read in the capture phase, as other listeners on the table
 * body, such as the tree view navigation, stop arrow keys from reaching the
 * cells.
 */
function initTable(this: Table): void {
    const table = this;
    const enabled = !!table.grid.cellSelection?.isEnabled();

    table.tableElement.classList.toggle(classNames.cellsSelectable, enabled);

    table.tbodyElement.addEventListener('keydown', (e: KeyboardEvent): void => {
        const cell = table.getCellFromElement(e.target);

        if (cell instanceof TableCell && e.target === cell.htmlElement) {
            onCellKeyDown(cell, e);
        }
    }, true);
}

/**
 * Starts a range on a press of the main mouse button, or extends the current
 * range to the cell when `Shift` is held.
 *
 * @param e
 * The event payload.
 */
function onCellMouseDown(
    this: TableCell,
    e: GridEvent<TableCell, MouseEvent>
): void {
    const controller = getController(this);
    const originalEvent = e.originalEvent;
    const position = getPosition(this);
    const target = originalEvent?.target;

    if (
        !controller ||
        !position ||
        !originalEvent ||
        originalEvent.button !== 0 ||
        (target instanceof Element && target.closest(interactiveSelector))
    ) {
        return;
    }

    if (originalEvent.shiftKey) {
        controller.extendRange(position);
    } else {
        controller.startRange(position);
    }

    controller.dragging = true;
    document.addEventListener('mouseup', (): void => {
        controller.dragging = false;
    }, { once: true });
}

/**
 * Extends the range being dragged out to the cell under the mouse.
 */
function onCellMouseOver(this: TableCell): void {
    const controller = getController(this);
    const position = getPosition(this);

    if (controller?.dragging && position) {
        controller.extendRange(position);
    }
}

/**
 * Extends the range with `Shift` and the arrow keys, and clears the selection
 * on `Escape`. The focus moves with the arrow keys as usual.
 *
 * @param cell
 * The focused cell.
 *
 * @param e
 * The keyboard event.
 */
function onCellKeyDown(cell: TableCell, e: KeyboardEvent): void {
    const controller = getController(cell);
    const position = getPosition(cell);
    const direction = arrowKeys[e.key];

    if (!controller || !position) {
        return;
    }

    if (e.key === 'Escape') {
        controller.clear();
    } else if (direction && e.shiftKey) {
        controller.moveRangeEnd(position, direction[0], direction[1]);
    }
}

/**
 * Applies the selected state to a cell rendered or reused for another row.
 */
function onCellRender(this: TableCell): void {
    getController(this)?.syncCell(this, this.row.id);
}

/**
 * Applies the selected state to a column header, and lets it select the
 * column when clicked with `Command` on macOS, `Control` elsewhere. The click
 * is caught before it reaches the header, so it does not also sort.
 */
function onHeaderRender(this: HeaderCell): void {
    const controller = getController(this);
    const element = this.htmlElement;

    if (!controller || !this.column) {
        return;
    }

    element.classList.toggle(
        classNames.columnSelected,
        controller.isColumnSelected(this.column.id)
    );

    if (headerElements.has(element)) {
        return;
    }

    headerElements.add(element);
    element.addEventListener('click', (e: MouseEvent): void => {
        // Read on click, as the cell may show another column by then.
        const column = this.column;
        const current = getController(this);

        if (
            !column ||
            !current ||
            !(isMac ? e.metaKey : e.ctrlKey) ||
            !column.viewport.grid.columnPolicy.getColumnSourceId(column.id)
        ) {
            return;
        }

        e.stopImmediatePropagation();
        e.preventDefault();
        current.toggleColumn(column.id);
    }, true);
}


/* *
 *
 *  Default Export
 *
 * */

export default {
    compose
} as const;
