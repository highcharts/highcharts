/* *
 *
 *  Grid Pro column moving composition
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

import type ColumnToolbar from
    '../../Core/Table/Header/ColumnToolbar/ColumnToolbar';
import type { DeepPartial } from '../../../Shared/Types';
import type Grid from '../../Core/Grid';
import type MenuPopup from
    '../../Core/Table/Header/ColumnToolbar/MenuPopup';
import type Options from '../../Core/Options';

import ColumnMoving from './ColumnMoving.js';
import ColumnToolbarClass from
    '../../Core/Table/Header/ColumnToolbar/ColumnToolbar.js';
import { defaultOptions as gridDefaultOptions } from '../../Core/Defaults.js';
import Globals from '../../Core/Globals.js';
import MenuPopupClass from
    '../../Core/Table/Header/ColumnToolbar/MenuPopup.js';
import MenuToolbarButton from
    '../../Core/Table/Header/ColumnToolbar/ToolbarButtons/MenuToolbarButton.js';
import MoveColumnMenuButton from './MoveColumnMenuButton.js';
import { addEvent, merge, pushUnique } from '../../../Shared/Utilities.js';


/* *
 *
 *  Declarations
 *
 * */

/**
 * Options to control moving a column.
 */
export interface ColumnMovingOptions {
    /**
     * Whether the user can change the position of the column, through the
     * actions in its header menu. A column that cannot be moved also stays
     * where it is when the columns around it move, so it separates the columns
     * on one side of it from the ones on the other.
     *
     * @default false
     *
     * @sample grid-pro/options/column-moving Moving columns
     */
    enabled?: boolean;
}

/**
 * Language options for moving columns.
 */
export interface ColumnMovingLangOptions {
    /**
     * Label of the header menu action that moves the column one position to
     * the left.
     *
     * @default 'Move left'
     */
    moveLeft?: string;

    /**
     * Label of the header menu action that moves the column one position to
     * the right.
     *
     * @default 'Move right'
     */
    moveRight?: string;
}


/* *
 *
 *  Composition
 *
 * */

/**
 * Default options for moving columns.
 */
export const defaultOptions: DeepPartial<Options> = {
    columnDefaults: {
        moving: {
            enabled: false
        }
    },
    lang: {
        columnMoving: {
            moveLeft: 'Move left',
            moveRight: 'Move right'
        }
    }
};

/**
 * Extends Grid Pro with moving columns from the header menu.
 *
 * @param GridClass
 * The class to extend.
 */
export function compose(
    GridClass: typeof Grid
): void {
    if (!pushUnique(Globals.composed, 'ColumnMoving')) {
        return;
    }

    merge(true, gridDefaultOptions, defaultOptions);

    addEvent(GridClass, 'beforeLoad', initColumnMoving);
    addEvent(ColumnToolbarClass, 'afterRenderButtons', addMenuToolbarButton);
    addEvent(MenuPopupClass, 'afterRenderContent', addMoveMenuButtons);
}

/**
 * Creates the column moving controller for a grid instance.
 */
function initColumnMoving(this: Grid): void {
    this.columnMoving = new ColumnMoving(this);
}

/**
 * Gives a movable column the header menu button, which the toolbar otherwise
 * only renders for a column too narrow for its own icons.
 */
function addMenuToolbarButton(this: ColumnToolbar): void {
    const { column } = this;

    if (
        !column.viewport.grid.columnMoving?.isColumnMovable(column.id) ||
        this.buttons.some(
            (button): boolean => button instanceof MenuToolbarButton
        )
    ) {
        return;
    }

    new MenuToolbarButton().add(this);
}

/**
 * Adds the move actions to the header menu of a movable column.
 */
function addMoveMenuButtons(this: MenuPopup): void {
    const column = this.button?.toolbar?.column;
    const grid = column?.viewport.grid;

    if (!column || !grid?.columnMoving?.isColumnMovable(column.id)) {
        return;
    }

    if (this.buttons.length > 0) {
        this.addDivider();
    }

    const lang = grid.options?.lang || {};
    new MoveColumnMenuButton(lang, -1).add(this);
    new MoveColumnMenuButton(lang, 1).add(this);
}


/* *
 *
 *  Declarations
 *
 * */

declare module '../../Core/Grid' {
    export default interface Grid {
        /**
         * The controller that moves the columns of the grid around.
         */
        columnMoving?: ColumnMoving;
    }
}

declare module '../../Core/Options' {
    interface ColumnOptions {
        /**
         * Options to control moving the column.
         *
         * @sample grid-pro/options/column-moving Moving columns
         */
        moving?: ColumnMovingOptions;
    }

    interface LangOptions {
        /**
         * Language options for moving columns.
         */
        columnMoving?: ColumnMovingLangOptions;
    }
}


/* *
 *
 *  Default Export
 *
 * */

export default {
    compose,
    defaultOptions
};
