/* *
 *
 *  Validator Composition.
 *
 *  (c) 2020-2026 Highsoft AS
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *
 *  Authors:
 *  - Sebastian Bochan
 *
 * */

'use strict';


/* *
 *
 *  Imports
 *
 * */

import type Table from '../../Core/Table/Table';
import type ColumnFiltering from '../../Core/Table/Actions/ColumnFiltering/ColumnFiltering';
import type {
    ValidateInputEvent
} from '../../Core/Table/Actions/ColumnFiltering/ColumnFiltering';
import type {
    FilterRuleDefinition,
    FilterRuleKey,
    RuleKey,
    RuleDefinition,
    ValidationNotificationsType
} from './Validator';

import Validator from './Validator.js';
import Globals from '../../Core/Globals.js';
import { addEvent, pushUnique } from '../../../Shared/Utilities.js';


/* *
 *
 *  Composition
 *
 * */

/**
 * Extends the grid classes with cell editing functionality.
 *
 * @param TableClass
 * The class to extend.
 *
 * @param ColumnFilteringClass
 * The column filtering class to extend.
 */
export function compose(
    TableClass: typeof Table,
    ColumnFilteringClass: typeof ColumnFiltering
): void {
    if (!pushUnique(Globals.composed, 'Validator')) {
        return;
    }

    addEvent(TableClass, 'beforeInit', initValidatorComposition);
    addEvent(TableClass, 'afterDestroy', destroy);
    addEvent(ColumnFilteringClass, 'validateInput', validateFilterInput);
}

/**
 * Callback function called after table initialization.
 */
function initValidatorComposition(this: Table): void {
    this.validator = new Validator(this);
}

/**
 * Callback function called after table destroy.
 */
function destroy(this: Table): void {
    this.validator?.destroy();
}

/**
 * Runs `filtering.validationRules` against the filter input.
 *
 * @param e
 * The validate input event.
 */
function validateFilterInput(
    this: ColumnFiltering,
    e: ValidateInputEvent
): void {
    const rules = this.column.options.filtering?.validationRules?.filter(
        (rule): boolean =>
            // Cell-bound rules are not supported for filter inputs.
            !unsupportedFilterRules.includes(
                typeof rule === 'string' ? rule : rule.validate as string
            )
    );

    if (rules?.length && !Validator.runRules(rules, this.column, {
        value: e.value,
        rawValue: e.rawValue,
        operator: e.condition
    })) {
        e.valid = false;
    }
}


/* *
 *
 *  Constants
 *
 * */

/**
 * Built-in rules that compare against an edited cell, so they can't be used
 * for filter inputs.
 */
const unsupportedFilterRules: unknown[] = ['unique', 'ignoreCaseUnique'];


/* *
 *
 *  Declarations
 *
 * */

declare module '../../Core/Table/Table' {
    export default interface Table {
        /**
         * The validator object.
         */
        validator?: Validator;
    }
}

declare module '../../Pro/CellEditing/CellEditingComposition' {
    interface ColumnEditModeOptions {
        /**
         * Validation options for the column.
         *
         * If not set, the validation rules are applied according to the data
         * type.
         *
         * Can be an array where each item can be
         * either a rule key (string) or a rule definition (object).
         *
         * @sample grid-pro/demo/validation Validation rules
         */
        validationRules?: (RuleKey|RuleDefinition)[];
    }
}

declare module '../../Core/Options' {
    interface ColumnFilteringOptions {
        /**
         * Validation rules for the filter input. The filter is only applied
         * when the input passes all rules; otherwise the column filter is
         * cleared and the input is marked with `aria-invalid`. Use it for
         * remote APIs that only accept values in a given format.
         *
         * Each item is either a built-in rule key or a rule definition with
         * a custom `validate` callback. Callbacks are called with the column
         * as `this`, and an object with `value`, `rawValue` and `operator`.
         * The `unique` and `ignoreCaseUnique` rules are not supported here.
         *
         * Rules run after {@link ColumnFilteringOptions.minLength}, and before
         * the {@link ColumnFilteringOptions.debounce} delay. Only values typed
         * in the filter input are validated.
         *
         * @example
         * ```js
         * columns: [{
         *   id: 'sku',
         *   filtering: {
         *     validationRules: [{
         *       validate: ({ rawValue }) => /^[A-Z]{3}-\d{3}$/.test(rawValue)
         *     }]
         *   }
         * }]
         * ```
         *
         * @sample grid-pro/options/filtering-validation-rules
         *         Filtering validation rules
         */
        validationRules?: (FilterRuleKey|FilterRuleDefinition)[];
    }

    interface LangOptions {
        /**
         * Localized validation notifications for predefined rules or custom
         * validators.
         */
        validationNotifications?: ValidationNotificationsType;
    }
}

/* *
 *
 *  Default Export
 *
 * */

export default {
    compose
} as const;
