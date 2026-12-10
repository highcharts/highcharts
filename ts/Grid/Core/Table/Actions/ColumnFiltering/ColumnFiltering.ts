/* *
 *
 *  Grid ColumnFiltering class
 *
 *  (c) 2020-2026 Highsoft AS
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *
 *  Authors:
 *  - Dawid Draguła
 *  - Sebastian Bochan
 *  - Kamil Kubik
 *
 * */


'use strict';

/* *
 *
 *  Imports
 *
 * */

import type { Column, ColumnDataType } from '../../Column';
import type { CellType as DataTableCellType } from '../../../../../Data/DataTable';
import type { Condition } from './FilteringTypes';
import type FilterCell from './FilterCell';
import type {
    FilteringCondition,
    LangOptions
} from '../../../Options';

import { makeHTMLElement } from '../../../GridUtils.js';
import FilteringController from '../../../Querying/FilteringController.js';
import Globals from '../../../Globals.js';
import { defaultOptions } from '../../../Defaults.js';
import {
    conditionsMap,
    operatorAliases
} from './FilteringTypes.js';
import {
    addEvent,
    defined,
    fireEvent,
    internalClearTimeout
} from '../../../../../Shared/Utilities.js';

/* *
 *
 *  Class
 *
 * */

/**
 * Class that manages filtering for a dedicated column.
 */
class ColumnFiltering {

    /* *
     *
     *  Static Methods
     *
     * */

    /**
     * Parses a camel case string to a readable string and capitalizes the first
     * letter.
     *
     * @param value
     * The camel case string to parse.
     *
     * @returns
     * The readable string with the first letter capitalized.
     */
    public static parseCamelCaseToReadable(value: string): string {
        const readable = value
            .replace(/([A-Z])/g, ' $1')
            .trim()
            .toLowerCase()
            .split(/\s+/).join(' ');
        return readable.charAt(0).toUpperCase() + readable.slice(1);
    }

    /**
     * Returns the localized label for a filtering operator.
     *
     * @param operator
     * The filtering operator.
     *
     * @param dataType
     * The column data type.
     *
     * @param lang
     * The grid language options.
     */
    public static getOperatorLabel(
        operator: string,
        dataType: ColumnDataType,
        lang?: LangOptions
    ): string {
        if (dataType === 'datetime') {
            const datetimeLabel =
                lang?.columnFilteringDateTimeOperators?.[operator as Condition];
            if (datetimeLabel) {
                return datetimeLabel;
            }
        }

        const label =
            lang?.columnFilteringOperators?.[operator as Condition] ??
            // TODO: Remove, deprecated
            lang?.columnFilteringConditions?.[operator as Condition];

        if (label) {
            return label;
        }

        return ColumnFiltering.parseCamelCaseToReadable(operator);
    }

    /**
     * Maps legacy filtering operators to their canonical names for UI use.
     * TODO: Remove, deprecated — only needed for `before`/`after` aliases.
     *
     * @param operator
     * The filtering operator from options or UI.
     */
    private static mapOperatorAliases(
        operator?: string
    ): Condition | undefined {
        if (!operator) {
            return;
        }

        return (
            operatorAliases[operator as keyof typeof operatorAliases] ??
            operator as Condition
        );
    }


    /* *
     *
     *  Properties
     *
     * */

    /**
     * The filtered column of the table.
     */
    public column: Column;

    /**
     * The filter cell of the column if the filtering is inline.
     */
    public inlineCell?: FilterCell;

    /**
     * The input element for the filtering. Can be of type `text`, `number`
     * or `date`.
     */
    public filterInput?: HTMLInputElement;

    /**
     * The select element setting the condition for the filtering.
     */
    public filterSelect?: HTMLSelectElement;

    /**
     * The button to clear the filtering.
     */
    public clearButton?: HTMLButtonElement;

    /**
     * Timer of the pending debounced filter input.
     */
    private debounceTimer?: number;


    /* *
    *
    *  Constructor
    *
    * */

    /**
     * Constructs filtering controller for a dedicated column.
     *
     * @param column
     * The filtered column.
     */
    constructor(column: Column) {
        this.column = column;

        // Drop a pending debounced filter when its table is destroyed, so it
        // doesn't run against a re-rendered or destroyed grid.
        addEvent(column.viewport, 'afterDestroy', (): void => {
            this.cancelDebounce();
        });
    }


    /* *
    *
    *  Methods
    *
    * */

    /**
     * Sets the value and operator for the filtering.
     *
     * @param value
     * The value to set.
     *
     * @param operator
     * The operator to set.
     */
    public async set(value?: string, operator?: Condition): Promise<void> {
        this.cancelDebounce();

        if (this.filterInput) {
            this.filterInput.value = value ?? '';
            this.filterInput.removeAttribute('aria-invalid');
        }

        const conditions = this.getAllowedConditions();
        const normalizedOperator = ColumnFiltering.mapOperatorAliases(operator);
        if (this.filterSelect) {
            this.filterSelect.value =
                (
                    normalizedOperator &&
                    conditions.includes(normalizedOperator)
                ) ?
                    normalizedOperator :
                    conditions[0];
        }

        this.updateFilterInputHint();

        await this.applyFilter({
            value,
            condition: normalizedOperator ?? conditions[0]
        });
    }

    /**
     * Refreshes the state of the filtering content by updating the select,
     * input and clear button according to the column filtering options.
     * @internal
     */
    public refreshState(): void {
        const colFilteringOptions = this.column.options.filtering;
        const operator =
            colFilteringOptions?.rule?.operator ??
            colFilteringOptions?.condition;
        const value =
            colFilteringOptions?.rule?.value ??
            colFilteringOptions?.value;
        if (this.filterSelect) {
            const conditions = this.getAllowedConditions();
            const normalizedOperator =
                ColumnFiltering.mapOperatorAliases(operator);
            this.filterSelect.value =
                (
                    normalizedOperator &&
                    conditions.includes(normalizedOperator)
                ) ?
                    normalizedOperator :
                    conditions[0];
        }

        if (this.filterInput) {
            this.filterInput.value =
                '' + (
                    value ?? ''
                );
            this.filterInput.removeAttribute('aria-invalid');
        }

        if (this.clearButton) {
            this.clearButton.disabled = !this.isFilteringApplied();
        }

        this.disableInputIfNeeded();
        this.updateFilterInputHint();
    }

    /**
     * Render the filtering content in the container.
     *
     * @param container
     * The container element.
     */
    public renderFilteringContent(container: HTMLElement): void {
        const column = this.column;
        const columnType = column.dataType;

        // Apply pending typed input before the inputs are replaced, for
        // example when the filter popup is reopened.
        if (defined(this.debounceTimer)) {
            this.applyFilterFromForm();
        }
        if (
            !column.viewport.grid.columnPolicy.isColumnFilteringEnabled(
                column.id
            )
        ) {
            return;
        }

        // Render the input wrapper.
        const inputWrapper = makeHTMLElement('div', {
            className: Globals.getClassName('columnFilterWrapper')
        }, container);

        if (
            !column.viewport.grid.columnPolicy
                .isFilterOperatorSelectHidden(column.id)
        ) {
            this.renderConditionSelect(inputWrapper);
        } else if (
            column.viewport.grid.columnPolicy
                .shouldRenderOperatorSpacer(
                    column.id,
                    column.viewport.grid.enabledColumns ?? []
                )
        ) {
            this.renderOperatorSelectSpacer(inputWrapper);
        }
        if (columnType !== 'boolean') {
            this.renderFilteringInput(inputWrapper, columnType);
        }

        this.renderClearButton(inputWrapper);
    }

    /**
     * Handles the keydown event for the filtering content. Used externally,
     * not in the class itself.
     *
     * @param e
     * The keyboard event.
     */
    public onKeyDown = (e: KeyboardEvent): void => {
        const contentOrder: HTMLElement[] = [];
        if (this.filterSelect && !this.filterSelect.disabled) {
            contentOrder.push(this.filterSelect);
        }
        if (this.filterInput && !this.filterInput.disabled) {
            contentOrder.push(this.filterInput);
        }
        if (this.clearButton && !this.clearButton.disabled) {
            contentOrder.push(this.clearButton);
        }

        const direction = {
            'ArrowDown': 1,
            'ArrowUp': -1
        }[e.key];

        if (direction && contentOrder.length) {
            e.preventDefault();
            const currentIndex = contentOrder.indexOf(e.target as HTMLElement);
            const n = contentOrder.length;
            contentOrder[(currentIndex + direction + n) % n].focus();
            return;
        }

        if (e.key === 'Enter') {
            if (e.target === this.clearButton) {
                e.preventDefault();
                void this.set();
                contentOrder[0]?.focus();
                return;
            }
        }
    };

    /**
     * Takes the filtering value and condition from the inputs and applies it
     * to the column.
     */
    private applyFilterFromForm(): void {
        this.cancelDebounce();

        const result: FilteringCondition = {
            condition: this.getActiveCondition()
        };

        if (this.filterInput) {
            // Input that is too short or fails validation clears the filter.
            result.value = this.isInputAccepted() ?
                this.filterInput.value :
                '';
        }

        if (
            result.condition &&
            this.getAllowedConditions().includes(result.condition)
        ) {
            void this.applyFilter(result);
        }
    }

    /**
     * Applies the filtering to the column.
     *
     * @param condition
     * The filtering condition.
     */
    private async applyFilter(condition: FilteringCondition): Promise<void> {
        const viewport = this.column.viewport;
        const querying = viewport.grid.querying;
        const filteringController = querying.filtering;
        const columnId = this.column.id;
        const a11y = viewport.grid.accessibility;
        const { value } = condition;

        fireEvent(this.column, 'beforeFilter', {
            target: this.column
        });

        this.updateClearButton();

        // Not the input state, as `filtering.minLength` and
        // `filtering.validationRules` can clear the filter while the input
        // still holds text.
        const filteringApplied = !!FilteringController.mapOptionsToFilter(
            columnId,
            condition
        );

        if (defined(value) && value !== '' && typeof value !== 'number') {
            condition.value = this.parseInputValue(String(value));
        }

        if (this.hasSameFilterCondition(columnId, condition)) {
            return;
        }

        this.column.setOptions({
            filtering: {
                rule: {
                    operator: condition.condition,
                    value: condition.value
                }
            }
        });

        const filteringOptions = this.column.viewport.grid.columnPolicy
            .getIndividualColumnOptions(this.column.id)
            ?.filtering;

        // The setOptions deep-merges filtering, so deprecated keys
        // would otherwise remain alongside rule after a user interaction.
        if (filteringOptions) {
            delete filteringOptions.condition;
            delete filteringOptions.value;
            delete filteringOptions.conditions;
        }

        const clearedColumnIds = filteringController.addColumnFilterCondition(
            columnId,
            condition
        );
        this.disableInputIfNeeded();

        await querying.proceed();
        await viewport.updateRows();

        for (const column of viewport.columns) {
            if (clearedColumnIds.includes(column.id)) {
                column.filtering?.refreshState();
                column.header?.toolbar?.refreshState();
            }
        }

        a11y?.userFilteredColumn({
            ...condition,
            columnId,
            rowsCount: viewport.rows.length
        }, filteringApplied);

        fireEvent(this.column, 'afterFilter', {
            target: this.column
        });
    }

    /**
     * Returns whether the next filtering options would produce the same
     * semantic filter condition as the current one.
     *
     * @param columnId
     * The column ID to compare filtering state for.
     *
     * @param options
     * The next filtering options to compare.
     */
    private hasSameFilterCondition(
        columnId: string,
        options: FilteringCondition
    ): boolean {
        const currentCondition = FilteringController.mapOptionsToFilter(
            columnId,
            this.column.options.filtering ?? {}
        );
        const nextCondition = FilteringController.mapOptionsToFilter(
            columnId,
            options
        );

        return FilteringController.filterConditionsEqual(
            currentCondition,
            nextCondition
        );
    }

    /**
     * Render the filtering input element, based on the column type.
     *
     * @param inputWrapper
     * Reference to the input wrapper.
     *
     * @param columnType
     * Reference to the column type.
     */
    private renderFilteringInput(
        inputWrapper: HTMLElement,
        columnType: Exclude<ColumnDataType, 'boolean'>
    ): void {
        // Render the input element.
        this.filterInput = makeHTMLElement('input', {
            className: Globals.getClassName('input')
        }, inputWrapper);
        this.filterInput.setAttribute('tabindex', '-1');

        const column = this.column;
        this.filterInput.setAttribute(
            'id',
            'filter-input-' + column.viewport.grid.id + '-' + column.id
        );

        if (columnType === 'number') {
            this.filterInput.type = 'number';
        } else if (columnType === 'datetime') {
            this.filterInput.type = 'date';
        } else {
            this.filterInput.type = 'text';
        }

        // Assign the default input value.
        const value =
            this.column.options.filtering?.rule?.value ??
            this.column.options.filtering?.value;
        if (value || value === 0) {
            this.filterInput.value = columnType === 'datetime' ?
                column.viewport.grid.time.dateFormat(
                    '%Y-%m-%d',
                    Number(value)
                ) :
                value.toString();
        }

        this.disableInputIfNeeded();
        this.updateFilterInputHint();

        const eventTypes = {
            string: ['keyup'],
            number: ['keyup', 'change'],
            datetime: ['change']
        } as const;

        for (const eventType of eventTypes[columnType]) {
            this.filterInput.addEventListener(eventType, (): void => {
                if (eventType === 'keyup') {
                    this.debounceFilterFromForm();
                } else {
                    this.applyFilterFromForm();
                }
            });
        }
    }

    /**
     * Applies the filter from the inputs once the user stops typing, after the
     * `filtering.debounce` delay.
     */
    private debounceFilterFromForm(): void {
        const { column } = this;
        const delay = column.options.filtering?.debounce ??
            column.viewport.grid.dataProvider?.filterDebounce ?? 0;

        // Input that is too short or fails validation clears the filter right
        // away, instead of waiting for the delay.
        if (!delay || !this.isInputAccepted()) {
            this.applyFilterFromForm();
            return;
        }

        this.cancelDebounce();
        this.updateClearButton();
        this.debounceTimer = setTimeout((): void => {
            this.applyFilterFromForm();
        }, delay);
    }

    /**
     * Checks if the filter input can be filtered by: it is at least
     * `filtering.minLength` long and passes the `validateInput` event
     * listeners. Marks the input with `aria-invalid` when validation fails.
     *
     * @returns
     * `true` if the input can be filtered by, `false` otherwise.
     */
    private isInputAccepted(): boolean {
        const input = this.filterInput;

        // A disabled input (`empty` and `notEmpty`) holds no value to check.
        if (!input || input.disabled) {
            return true;
        }

        const rawValue = input.value;

        if (
            rawValue.length < (this.column.options.filtering?.minLength ?? 0)
        ) {
            input.removeAttribute('aria-invalid');
            return false;
        }

        const e: ValidateInputEvent = {
            condition: this.getActiveCondition(),
            rawValue,
            valid: true,
            value: rawValue ? this.parseInputValue(rawValue) : rawValue
        };

        // Empty input clears the filter, so there is nothing to validate.
        if (rawValue) {
            fireEvent(this, 'validateInput', e);
        }

        if (e.valid) {
            input.removeAttribute('aria-invalid');
        } else {
            input.setAttribute('aria-invalid', 'true');
        }

        return e.valid;
    }

    /**
     * Parses the filter input value according to the column data type.
     *
     * @param value
     * The raw input value.
     *
     * @returns
     * The parsed value.
     */
    private parseInputValue(value: string): DataTableCellType {
        switch (this.column.dataType) {
            case 'number':
                return Number(value);
            case 'datetime':
                return new Date(`${value}Z`).getTime();
        }
        return value;
    }

    /**
     * Cancels the pending debounced filter, if any.
     */
    private cancelDebounce(): void {
        internalClearTimeout(this.debounceTimer);
        delete this.debounceTimer;
    }

    /**
     * Enables the clear button when the inputs hold a filter, and disables it
     * otherwise.
     *
     * @returns
     * `true` if the inputs hold a filter, `false` otherwise.
     */
    private updateClearButton(): boolean {
        const clearButton = this.clearButton;
        const filteringApplied = this.isFilteringApplied();
        if (clearButton && clearButton.disabled === filteringApplied) {
            clearButton.disabled = !filteringApplied;
        }
        return filteringApplied;
    }

    /**
     * Reserves the operator select row height in inline filtering when the
     * select is hidden, so value inputs align across columns.
     *
     * @param inputWrapper
     * Reference to the input wrapper.
     */
    private renderOperatorSelectSpacer(inputWrapper: HTMLElement): void {
        const spacer = makeHTMLElement('div', {
            className: Globals.getClassName('columnFilterOperatorSpacer') +
                ' ' + Globals.getClassName('input'),
            innerText: '\u00a0'
        }, inputWrapper);

        spacer.setAttribute('aria-hidden', 'true');
    }

    /**
     * Render the condition select element.
     *
     * @param inputWrapper
     * Reference to the input wrapper.
     */
    private renderConditionSelect(inputWrapper: HTMLElement): void {
        // Render the select element.
        this.filterSelect = makeHTMLElement('select', {
            className: Globals.getClassName('input')
        }, inputWrapper);
        this.filterSelect.setAttribute('tabindex', '-1');

        const column = this.column;
        this.filterSelect.setAttribute(
            'id',
            'filter-select-' + column.viewport.grid.id + '-' + column.id
        );

        const conditions = this.getAllowedConditions();
        const lang = column.viewport.grid.options?.lang;

        // Render the options.
        for (const condition of conditions) {
            const optionElement = document.createElement('option');
            optionElement.value = condition;
            optionElement.textContent = ColumnFiltering.getOperatorLabel(
                condition,
                column.dataType,
                lang
            );
            this.filterSelect.appendChild(optionElement);
        }

        // Use operator from options or first available operator as default.
        const filteringOperator = ColumnFiltering.mapOperatorAliases(
            column.options.filtering?.rule?.operator ??
            column.options.filtering?.condition
        );
        if (filteringOperator && conditions.includes(filteringOperator)) {
            this.filterSelect.value = filteringOperator;
        } else {
            this.filterSelect.value = conditions[0];
        }

        this.disableInputIfNeeded();

        // Attach event listener.
        this.filterSelect.addEventListener('change', (): void => {
            this.applyFilterFromForm();
        });
    }

    private renderClearButton(inputWrapper: HTMLElement): void {
        this.clearButton = makeHTMLElement('button', {
            className: Globals.getClassName('clearFilterButton'),
            innerText: 'Clear filter' // TODO(lang): Lang
        }, inputWrapper);
        this.clearButton.setAttribute('tabindex', '-1');
        this.clearButton.disabled = !this.isFilteringApplied();
        this.clearButton.addEventListener('click', (): void => {
            void this.set();
        });
    }

    /**
     * Checks if filtering is applied to the column.
     *
     * @returns
     * `true` if filtering is applied to the column, `false` otherwise.
     */
    private isFilteringApplied(): boolean {
        const { filterInput: input } = this;
        const { dataType } = this.column;
        const condition = this.getActiveCondition();

        if (dataType === 'boolean') {
            return condition !== 'all';
        }

        if (condition === 'empty' || condition === 'notEmpty') {
            return true;
        }

        return input?.value !== '';
    }

    /**
     * Updates the filter input placeholder or aria-label when the operator
     * select is hidden.
     */
    private updateFilterInputHint(): void {
        const input = this.filterInput;
        const column = this.column;

        if (!input) {
            return;
        }

        const hideOperatorSelect = column.viewport.grid.columnPolicy
            .isFilterOperatorSelectHidden(column.id);

        if (!hideOperatorSelect) {
            input.placeholder =
                column.viewport.grid.options?.lang?.filterValuePlaceholder ??
                defaultOptions.lang?.filterValuePlaceholder ??
                '';
            input.removeAttribute('aria-label');
            return;
        }

        const operatorLabel = ColumnFiltering.getOperatorLabel(
            this.getActiveCondition(),
            column.dataType,
            column.viewport.grid.options?.lang
        );

        if (column.dataType === 'datetime') {
            input.setAttribute('aria-label', operatorLabel);
        } else {
            input.placeholder = operatorLabel;
        }
    }

    /**
     * Disables the input element if the condition is `empty` or `notEmpty`.
     */
    private disableInputIfNeeded(): void {
        const { filterInput: input } = this;
        const condition = this.getActiveCondition();

        if (!input) {
            return;
        }

        if (condition === 'empty' || condition === 'notEmpty') {
            input.disabled = true;
        } else if (input.disabled) {
            input.disabled = false;
        }
    }

    /**
     * Returns the current filtering operator from the dropdown or options.
     */
    private getActiveCondition(): Condition {
        if (this.filterSelect) {
            return this.filterSelect.value as Condition;
        }

        const conditions = this.getAllowedConditions();
        const filteringOperator = ColumnFiltering.mapOperatorAliases(
            this.column.options.filtering?.rule?.operator ??
            this.column.options.filtering?.condition
        );

        if (filteringOperator && conditions.includes(filteringOperator)) {
            return filteringOperator;
        }

        return conditions[0];
    }

    /**
     * Focuses the first filter control in tab order for inline filtering.
     */
    public focusFirstControl(): void {
        if (!this.filterSelect?.disabled) {
            this.filterSelect?.focus();
            return;
        }

        if (!this.filterInput?.disabled) {
            this.filterInput?.focus();
            return;
        }

        if (!this.clearButton?.disabled) {
            this.clearButton?.focus();
        }
    }

    /**
     * Returns the list of filtering conditions available for the current
     * column, optionally restricted by column filtering options.
     */
    private getAllowedConditions(): readonly Condition[] {
        const column = this.column;
        const grid = column.viewport.grid;
        const defaultTypeConditions = conditionsMap[column.dataType];
        const columnConditions =
            grid.columnPolicy.getIndividualColumnOptions(column.id)
                ?.filtering?.operators ??
            grid.columnPolicy.getIndividualColumnOptions(column.id)
                ?.filtering?.conditions ??
            grid.options?.columnDefaults?.filtering?.operators ??
            grid.options?.columnDefaults?.filtering?.conditions;

        if (!columnConditions?.length) {
            return defaultTypeConditions;
        }

        const allowedSet = new Set(
            columnConditions.map((operator): Condition =>
                ColumnFiltering.mapOperatorAliases(operator) ??
                    operator as Condition
            )
        );
        const allowed = defaultTypeConditions.filter((c): boolean =>
            allowedSet.has(c)
        );

        return allowed.length ? allowed : defaultTypeConditions;
    }
}


/* *
 *
 *  Declarations
 *
 * */

/**
 * Event fired by `ColumnFiltering` on `validateInput`, when the filter input
 * is about to be applied. Listeners set `valid` to `false` to clear the
 * column filter instead.
 * @internal
 */
export interface ValidateInputEvent {
    /**
     * The active filtering condition.
     */
    condition: Condition;

    /**
     * The raw input value.
     */
    rawValue: string;

    /**
     * Whether the input can be filtered by.
     */
    valid: boolean;

    /**
     * The input value, parsed according to the column data type.
     */
    value: DataTableCellType;
}

/* *
 *
 *  Default Export
 *
 * */

export default ColumnFiltering;
