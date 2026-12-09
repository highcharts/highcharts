/* *
 *
 *  Grid Value List Filter class
 *
 *  (c) 2020-2026 Highsoft AS
 *
 *  A commercial license may be required depending on use.
 *  See www.highcharts.com/license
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

import type Button from '../../../UI/Button';
import type ColumnFiltering from './ColumnFiltering';
import type { ValueListCondition } from './FilteringTypes';
import type {
    FilteringRuleItem,
    ValueListFilterLangOptions
} from '../../../Options';

import Globals from '../../../Globals.js';
import ValueListPopup from './ValueListPopup.js';
import {
    focusNextControl,
    formatText,
    joinClassNames,
    makeHTMLElement
} from '../../../GridUtils.js';
import { isArray } from '../../../../../Shared/Utilities.js';


/* *
 *
 *  Constants
 *
 * */

const classNames = {
    items: Globals.classNamePrefix + 'value-list-items',
    item: Globals.classNamePrefix + 'value-list-item',
    toggle: Globals.classNamePrefix + 'value-list-toggle'
};

/**
 * The operators of the radio buttons, in their order.
 */
const modes: ValueListCondition[] = ['oneOf', 'noneOf'];


/* *
 *
 *  Class
 *
 * */

/**
 * The value editor of the `oneOf` filtering operator: the unique values of the
 * column, each with a checkbox. It renders as a list where the filter UI has
 * the room for it, and behind a button opening a popup in the filter row.
 */
class ValueListFilter implements Button {

    /* *
     *
     *  Properties
     *
     * */

    /**
     * The column filtering the value list belongs to.
     */
    public filtering: ColumnFiltering;

    /**
     * The popup holding the list in inline filtering.
     */
    public popup?: ValueListPopup;

    /**
     * Resolves once the values of the last rendered list are loaded.
     */
    public loading?: Promise<void>;

    /**
     * The unique values of the column, blanks first.
     */
    private values: FilteringRuleItem[] = [];

    /**
     * The selected values of the column.
     */
    private selected = new Set<FilteringRuleItem>();

    /**
     * The checkboxes of the values, in the order of the list.
     */
    private itemInputs: HTMLInputElement[] = [];

    /**
     * The button opening the popup in inline filtering.
     */
    private toggleButton?: HTMLButtonElement;

    /**
     * The element holding the checkboxes.
     */
    private itemsElement?: HTMLElement;

    /**
     * The checkbox toggling every value.
     */
    private selectAllInput?: HTMLInputElement;

    /**
     * The radio buttons including or excluding the checked values.
     */
    private modeInputs: HTMLInputElement[] = [];


    /* *
     *
     *  Constructor
     *
     * */

    /**
     * Constructs the value list of a filtered column.
     *
     * @param filtering
     * The column filtering the value list belongs to.
     */
    constructor(filtering: ColumnFiltering) {
        this.filtering = filtering;
    }


    /* *
     *
     *  Methods
     *
     * */

    /**
     * Renders the value editor.
     *
     * @param container
     * The element to render the editor in.
     */
    public render(container: HTMLElement): void {
        const column = this.filtering.column;

        if (
            !column.viewport.grid.columnPolicy
                .isColumnInlineFilteringEnabled(column.id)
        ) {
            return this.renderList(container);
        }

        // The list does not fit the filter row, so it opens in a popup.
        const button = makeHTMLElement<HTMLButtonElement>('button', {
            className: joinClassNames(
                Globals.getClassName('input'),
                classNames.toggle
            ),
            innerText: this.getSummary()
        }, container);

        button.type = 'button';
        button.setAttribute('tabindex', '-1');
        button.addEventListener('click', (): void => {
            this.popup ??= new ValueListPopup(this);
            this.popup.toggle(button);
        });

        this.toggleButton = button;
    }

    /**
     * Renders the checkbox of every value, and the one toggling them all,
     * once the values are loaded.
     *
     * @param container
     * The element to render the list in.
     */
    public renderList(container: HTMLElement): void {
        const lang = this.getLang();
        const column = this.filtering.column;

        // The radio buttons pick the operator. Switching keeps the checked
        // values of an applied filter, otherwise the list starts over.
        this.modeInputs = modes.map((mode): HTMLInputElement => {
            const input = this.renderItem(
                container,
                (mode === 'oneOf' ? lang.include : lang.exclude) || '',
                (): void => {
                    const value = column.options.filtering?.rule?.value;
                    void this.filtering.set(
                        isArray(value) ? value : void 0,
                        mode
                    );
                    this.refresh();
                }
            );
            input.type = 'radio';
            input.removeAttribute('class');
            input.name = 'value-list-mode-' + column.viewport.grid.id +
                '-' + column.id;

            return input;
        });

        const items = this.itemsElement = makeHTMLElement('div', {
            className: classNames.items
        }, container);

        this.itemInputs = [];
        delete this.selectAllInput;

        this.loading = this.getUniqueValues().then((values): void => {
            // A newer list replaced this one while the values were loading.
            if (this.itemsElement !== items) {
                return;
            }

            this.values = values;
            this.loadSelection();

            this.selectAllInput = this.renderItem(
                items,
                this.getLang().selectAll || '',
                (checked): void => this.toggle(values, checked)
            );

            for (const value of values) {
                this.itemInputs.push(this.renderItem(
                    items,
                    this.getLabel(value),
                    (checked): void => this.toggle([value], checked)
                ));
            }

            this.refreshChecked();

            // The popup holding the list was positioned while it was empty.
            this.filtering.column.viewport.grid.popups.forEach(
                (popup): void => popup.reflow()
            );
        });
    }

    /**
     * Returns the controls of the editor, in the order the arrow keys navigate
     * them.
     */
    public getControls(): HTMLElement[] {
        return this.toggleButton ? [this.toggleButton] : this.getListControls();
    }

    /**
     * Handles the keydown event of the popup holding the list, so that the
     * arrow keys navigate the checkboxes there too.
     *
     * @param e
     * The keyboard event.
     */
    public onKeyDown(e: KeyboardEvent): void {
        focusNextControl(this.getListControls(), e);
    }

    /**
     * Re-reads the applied selection, so that the list and the button follow
     * the filter when it changes outside of them.
     */
    public refresh(): void {
        this.loadSelection();

        if (this.toggleButton) {
            this.toggleButton.innerText = this.getSummary();
        }

        if (this.itemsElement?.isConnected) {
            this.refreshChecked();
        }
    }

    /**
     * Focuses the first checkbox of the rendered list, once it is loaded.
     */
    public async focusList(): Promise<void> {
        await this.loading;
        this.selectAllInput?.focus();
    }

    public focus(): void {
        this.toggleButton?.focus();
    }

    public setHighlighted(highlighted: boolean): void {
        this.toggleButton?.classList.toggle(
            Globals.getClassName('buttonSelected'),
            highlighted
        );
    }

    public setActive(): void {
        // The button reads its state from the applied selection instead.
    }

    /**
     * Selects or deselects values and filters the column with the result.
     *
     * @param values
     * The values to select or deselect.
     *
     * @param checked
     * Whether the values become selected.
     */
    private toggle(values: FilteringRuleItem[], checked: boolean): void {
        for (const value of values) {
            if (checked) {
                this.selected.add(value);
            } else {
                this.selected.delete(value);
            }
        }

        this.refreshChecked();

        const mode = this.getMode();
        const selected = this.values.filter(
            (value): boolean => this.selected.has(value)
        );

        // Selecting every value for `oneOf`, or none for `noneOf`, clears the
        // filter, so that the column is not marked as filtered.
        const noFilter = mode === 'noneOf' ?
            !selected.length :
            selected.length === this.values.length;

        void this.filtering.set(noFilter ? void 0 : selected, mode);
    }

    /**
     * Returns the operator of the applied rule, `oneOf` by default.
     */
    private getMode(): ValueListCondition {
        return this.filtering.column.options.filtering?.rule?.operator ===
            'noneOf' ? 'noneOf' : 'oneOf';
    }

    /**
     * Returns the radio buttons and checkboxes in the order the arrow keys
     * navigate them.
     */
    private getListControls(): HTMLElement[] {
        return this.selectAllInput ?
            [...this.modeInputs, this.selectAllInput, ...this.itemInputs] :
            [];
    }

    /**
     * Renders one labeled checkbox of the list.
     *
     * @param parent
     * The element to render the checkbox in.
     *
     * @param label
     * The label of the checkbox.
     *
     * @param onChange
     * Callback invoked with the new state of the checkbox.
     */
    private renderItem(
        parent: HTMLElement,
        label: string,
        onChange: (checked: boolean) => void
    ): HTMLInputElement {
        const item = makeHTMLElement('label', {
            className: classNames.item
        }, parent);

        const input = makeHTMLElement<HTMLInputElement>('input', {
            className: Globals.getClassName('input')
        }, item);
        input.type = 'checkbox';
        input.setAttribute('tabindex', '-1');
        input.addEventListener('change', (): void => {
            onChange(input.checked);
        });

        makeHTMLElement('span', { innerText: label }, item);

        return input;
    }

    /**
     * Checks the boxes of the selected values, without re-rendering them, so
     * that the clicked checkbox keeps the focus.
     */
    private refreshChecked(): void {
        const values = this.values;
        let selectedCount = 0;

        for (let i = 0, iEnd = this.modeInputs.length; i < iEnd; ++i) {
            this.modeInputs[i].checked = modes[i] === this.getMode();
        }

        for (let i = 0, iEnd = this.itemInputs.length; i < iEnd; ++i) {
            const checked = this.selected.has(values[i]);

            this.itemInputs[i].checked = checked;
            selectedCount += checked ? 1 : 0;
        }

        if (this.selectAllInput) {
            this.selectAllInput.checked = (
                values.length > 0 && selectedCount === values.length
            );
            this.selectAllInput.indeterminate = (
                selectedCount > 0 && selectedCount < values.length
            );
        }
    }

    /**
     * Reads the applied selection from the column options. Without an applied
     * rule, every value is selected for `oneOf` and none for `noneOf`.
     */
    private loadSelection(): void {
        const value = this.filtering.column.options.filtering?.rule?.value;

        this.selected = new Set(
            isArray(value) ? value :
                this.getMode() === 'noneOf' ? [] : this.values
        );
    }

    /**
     * Returns the values offered in the list: the `filtering.values` option
     * when it is set, otherwise the unique values of the column from the data
     * provider, sorted, with a blank entry when the column holds empty cells.
     */
    private async getUniqueValues(): Promise<FilteringRuleItem[]> {
        const column = this.filtering.column;
        const optionValues = column.options.filtering?.values;
        if (optionValues) {
            return optionValues;
        }

        const { columnPolicy, dataProvider } = column.viewport.grid;
        const sourceColumnId = columnPolicy.getColumnSourceId(column.id);
        if (!dataProvider || !sourceColumnId) {
            return [];
        }

        // The provider lists the values regardless of the filters, so that
        // excluding a value does not remove it from the list.
        const data = await dataProvider.getUniqueValues(sourceColumnId);
        const values: FilteringRuleItem[] = [];
        let hasBlanks = false;

        for (const value of data) {
            if (value === null || value === '' || value === void 0) {
                hasBlanks = true;
            } else {
                values.push(value);
            }
        }

        values.sort((a, b): number => (
            typeof a === 'number' && typeof b === 'number' ?
                a - b :
                String(a).localeCompare(String(b))
        ));

        if (hasBlanks) {
            values.unshift(null);
        }

        return values;
    }

    /**
     * Returns the label a value is listed with.
     *
     * @param value
     * The value to label.
     */
    private getLabel(value: FilteringRuleItem): string {
        if (value === null) {
            return this.getLang().blanks || '';
        }

        const column = this.filtering.column;
        if (column.dataType === 'datetime') {
            return column.viewport.grid.time.dateFormat(
                '%Y-%m-%d',
                Number(value)
            );
        }

        return String(value);
    }

    /**
     * Returns the label of the button opening the popup.
     */
    private getSummary(): string {
        const lang = this.getLang();
        const value = this.filtering.column.options.filtering?.rule?.value;

        return isArray(value) ?
            formatText(lang.selected || '', { count: value.length }) :
            lang.all || '';
    }

    /**
     * Returns the language options of the value list.
     */
    private getLang(): ValueListFilterLangOptions {
        return (
            this.filtering.column.viewport.grid.options
                ?.lang?.valueListFilter || {}
        );
    }
}


/* *
 *
 *  Default Export
 *
 * */

export default ValueListFilter;
