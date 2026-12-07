/* *
 *
 *  Grid Search Composition
 *
 *  (c) 2020-2026 Highsoft AS
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *  Authors:
 *  - Andrzej Bułeczka
 *
 * */

'use strict';


/* *
 *
 *  Imports
 *
 * */

import type Grid from '../../Core/Grid';
import type { ProcessUpdateDiffEvent } from '../../Core/Grid';
import type {
    FilterCondition
} from '../../../Data/Modifiers/FilterModifierOptions';

import { defaultOptions } from '../../Core/Defaults.js';
import Globals from '../../Core/Globals.js';
import GridUtils from '../../Core/GridUtils.js';
import { hasDataTableProvider } from '../../Core/Data/DataProvider.js';
import {
    addEvent,
    internalClearTimeout,
    merge,
    pushUnique
} from '../../../Shared/Utilities.js';

const { makeHTMLElement } = GridUtils;


/* *
 *
 *  Declarations
 *
 * */

/**
 * Search options, filtering the rows by text across columns.
 */
export interface SearchOptions {
    /**
     * Ids of the columns to search. By default, all data columns except the
     * disabled ones are searched.
     */
    columns?: string[];

    /**
     * Whether to render the search input above the table. The `value` filters
     * the rows also without the input.
     *
     * @default false
     */
    enabled?: boolean;

    /**
     * Text to search for in the raw cell values, case-insensitive. A row
     * matches when each whitespace-separated term is found in at least one of
     * the searched columns. The result is combined with the column and global
     * filters using the `and` operator. Updated by the search input.
     *
     * Not supported with the remote data provider yet.
     *
     * @example
     * ```js
     * search: {
     *     enabled: true,
     *     value: 'john oslo'
     * }
     * ```
     */
    value?: string;
}


/* *
 *
 *  Composition
 *
 * */

/**
 * Composes Grid Pro with the search.
 *
 * @param GridClass
 * Grid class to extend.
 */
export function compose(GridClass: typeof Grid): void {
    if (!pushUnique(Globals.composed, 'Search')) {
        return;
    }

    merge(true, defaultOptions, { lang: { search: 'Search' } });

    addEvent(GridClass, 'afterRenderViewport', renderInput);
    addEvent(GridClass, 'getFilterConditions', onGetFilterConditions);
    addEvent(GridClass, 'processUpdateDiff', onProcessUpdateDiff);
}

/**
 * Adds the search condition to the filter conditions. Skipped for providers
 * without a local data table, e.g. the remote one.
 *
 * @param e
 * Event with the filter conditions.
 *
 * @param e.conditions
 * Filter conditions combined with the `and` operator.
 */
function onGetFilterConditions(
    this: Grid,
    e: { conditions: FilterCondition[] }
): void {
    const { columnPolicy, dataProvider, options } = this;
    const search = options?.search;
    const terms = search?.value?.match(/\S+/g);
    const table = (
        terms &&
        hasDataTableProvider(dataProvider) &&
        dataProvider.getDataTable()
    );

    if (!table) {
        return;
    }

    const getSourceId = (id: string): string | undefined =>
        columnPolicy.getColumnSourceId(id);
    const disabledIds = columnPolicy.getColumnIds().filter(
        (id): boolean =>
            columnPolicy.getIndividualColumnOptions(id)?.enabled === false
    ).map(getSourceId);
    const columnIds = (
        search?.columns?.map(getSourceId) || table.getColumnIds()
    ).filter((id): id is string => (
        !!id && table.hasColumns([id]) && !disabledIds.includes(id)
    ));

    if (!columnIds.length) {
        return;
    }

    for (const value of terms) {
        e.conditions.push({
            operator: 'or',
            conditions: columnIds.map((columnId): FilterCondition => ({
                columnId,
                operator: 'contains',
                value
            }))
        });
    }
}

/**
 * Requeries the data instead of re-rendering the grid when the search value
 * or columns change, and syncs the input with the value.
 *
 * @param e
 * Update diff event.
 */
function onProcessUpdateDiff(this: Grid, e: ProcessUpdateDiffEvent): void {
    const { search } = e.diff;

    if (search && !('enabled' in search)) {
        if (this.searchInput) {
            this.searchInput.value = this.options?.search?.value || '';
        }

        delete e.diff.search;
        e.flags.add('filtering');
    }
}

/**
 * Renders the search input after the caption.
 */
function renderInput(this: Grid): void {
    const { captionElement, contentWrapper, options } = this;
    const label = options?.lang?.search;
    let timeout: number | undefined;

    delete this.searchInput;

    if (!options?.search?.enabled || !contentWrapper) {
        return;
    }

    const input = this.searchInput = makeHTMLElement<HTMLInputElement>(
        'input',
        {
            className: Globals.getClassName('input') + ' ' +
                Globals.classNamePrefix + 'search'
        }
    );

    input.type = 'search';
    input.value = options.search.value || '';
    input.placeholder = label || '';
    input.setAttribute('aria-label', label || '');
    input.addEventListener('input', (): void => {
        internalClearTimeout(timeout);
        timeout = setTimeout((): void => {
            if (input.isConnected) {
                void this.update({ search: { value: input.value } });
            }
        }, 300);
    });

    // A caption left from a previous render is detached, without siblings.
    contentWrapper.insertBefore(
        input,
        captionElement?.nextSibling || contentWrapper.firstChild
    );
}


/* *
 *
 *  Declarations
 *
 * */

declare module '../../Core/Grid' {
    export default interface Grid {
        /**
         * The search input, if enabled.
         * @internal
         */
        searchInput?: HTMLInputElement;
    }
}

declare module '../../Core/Options' {
    interface LangOptions {
        /**
         * Placeholder and label of the search input.
         *
         * @default 'Search'
         */
        search?: string;
    }

    interface Options {
        /**
         * Search options, filtering the rows by text across columns.
         *
         * @sample grid-pro/options/search
         */
        search?: SearchOptions;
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
