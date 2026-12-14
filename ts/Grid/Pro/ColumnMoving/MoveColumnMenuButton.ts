/* *
 *
 *  Grid Pro move column menu button class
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

import type { LangOptions } from '../../Core/Options';
import type MenuPopup from
    '../../Core/Table/Header/ColumnToolbar/MenuPopup';

import MenuButton from '../../Core/UI/MenuButton.js';
import { defined } from '../../../Shared/Utilities.js';


/* *
 *
 *  Class
 *
 * */

/**
 * The menu button that moves the column one position to the left or to the
 * right.
 */
class MoveColumnMenuButton extends MenuButton {

    /* *
     *
     *  Properties
     *
     * */

    public override menu?: MenuPopup;

    /**
     * How many positions, and in which direction, the button moves the column.
     */
    private offset: (-1|1);


    /* *
     *
     *  Constructor
     *
     * */

    /**
     * Constructs the button.
     *
     * @param langOptions
     * The language options of the grid.
     *
     * @param offset
     * How many positions, and in which direction, the button moves the column.
     */
    constructor(
        langOptions: LangOptions,
        offset: typeof MoveColumnMenuButton.prototype.offset
    ) {
        super({
            icon: offset < 0 ? 'chevronLeft' : 'chevronRight',
            label: langOptions.columnMoving?.[
                offset < 0 ? 'moveLeft' : 'moveRight'
            ] || ''
        });

        this.offset = offset;
    }


    /* *
     *
     *  Methods
     *
     * */

    public override add(menu: MenuPopup): this | undefined {
        // The column is only known once the button joins a menu, and the
        // disabled state is read while the button renders.
        this.options.disabled = !defined(this.getTargetIndex(menu));

        return super.add(menu);
    }

    protected override clickHandler(event: MouseEvent): void {
        super.clickHandler(event);

        const menu = this.menu;
        const column = menu?.button?.toolbar?.column;
        const toIndex = menu && this.getTargetIndex(menu);

        if (!column || !menu || !defined(toIndex)) {
            return;
        }

        const { grid } = column.viewport;
        const columnId = column.id;

        // The move re-renders the viewport, which this menu hangs off.
        menu.hide();

        void grid.columnMoving?.moveColumn(columnId, toIndex).then(
            // Hand the keyboard back the column it just moved, which the
            // re-render has replaced with a new header cell.
            (): void => {
                grid.viewport?.columns.find(
                    (col): boolean => col.id === columnId
                )?.header?.htmlElement.focus();
            }
        );
    }

    /**
     * Returns the position the button moves the column to, or `undefined` when
     * the column cannot go there.
     *
     * @param menu
     * The menu the button belongs to.
     */
    private getTargetIndex(menu: MenuPopup): number | undefined {
        const column = menu.button?.toolbar?.column;
        const columnMoving = column?.viewport.grid.columnMoving;

        if (!column || !columnMoving) {
            return;
        }

        const toIndex =
            columnMoving.getColumnPosition(column.id) + this.offset;

        return columnMoving.canMoveColumn(column.id, toIndex) ?
            toIndex :
            void 0;
    }
}


/* *
 *
 *  Default Export
 *
 * */

export default MoveColumnMenuButton;
