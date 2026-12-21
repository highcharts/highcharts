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
import type {
    AdvancedFilteringGroup,
    AdvancedFilteringOptions,
    AdvancedFilteringRule
} from '../AdvancedFiltering/AdvancedFilteringComposition';

import { mapGroup } from '../AdvancedFiltering/AdvancedFilteringComposition.js';
import { defaultOptions } from '../../Core/Defaults.js';
import Globals from '../../Core/Globals.js';
import {
    formatText,
    joinClassNames,
    makeHTMLElement
} from '../../Core/GridUtils.js';
import { hasDataTableProvider } from '../../Core/Data/DataProvider.js';
import { addEvent, merge, pushUnique } from '../../../Shared/Utilities.js';


/* *
 *
 *  Declarations
 *
 * */

/**
 * The search options for the grid, filtering the rows by text across columns.
 */
export interface SearchOptions {
    /**
     * The ids of the columns to search. By default, the search covers the
     * displayed columns except the `datetime` ones. Columns without data in
     * the table, e.g. summary columns that are not materialized, are skipped.
     */
    columns?: string[];

    /**
     * The delay in milliseconds between the last keystroke in the search input
     * and applying the search. Each keystroke restarts the delay, so the search
     * is applied once the user stops typing. Set to `0` to search on every
     * keystroke.
     *
     * @default 300 for remote data, otherwise 0
     */
    debounce?: number;

    /**
     * Enable or disable the search input above the table. The `value` filters
     * the rows also when the input is disabled.
     *
     * @default false
     */
    enabled?: boolean;

    /**
     * Callback function building the filtering rules from the search text,
     * replacing the default search logic. The rules have the same structure as
     * the global `filtering` options. Not called for an empty or too short
     * text, or with remote data.
     *
     * @example
     * ```js
     * search: {
     *     enabled: true,
     *     getRules: text => ({
     *         logic: 'or',
     *         rules: [{
     *             columnId: 'name',
     *             operator: 'beginsWith',
     *             value: text
     *         }, {
     *             columnId: 'id',
     *             operator: 'equals',
     *             value: Number(text)
     *         }]
     *     })
     * }
     * ```
     *
     * @sample grid-pro/options/search-custom-logic Search with custom logic
     */
    getRules?: SearchRulesCallback;

    /**
     * The minimum number of characters in the search value, without the
     * surrounding whitespace, before the search is applied. A shorter value
     * doesn't filter the rows. Combined with `debounce`, the delay only starts
     * once the input is long enough.
     *
     * @default 0
     */
    minLength?: number;

    /**
     * The text to search for in the raw cell values, case-insensitive. A row
     * matches when each whitespace-separated term is found in at least one of
     * the searched columns, unless `getRules` defines other rules. Formatted
     * values, e.g. dates, are not matched. The result is combined with the
     * column and global filters using the `and` operator. The search input
     * updates the value.
     *
     * With remote data, the value is sent to the server instead, as the
     * `{search}` template variable of `dataSource` or as `query.search` in
     * `fetchCallback`, and the server applies its own search logic. The
     * `columns` option doesn't apply then.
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

/**
 * Callback function building the filtering rules from the search text.
 *
 * @param text
 * The search text, trimmed, at least `search.minLength` characters long.
 *
 * @param columnIds
 * The ids of the columns searched by default, see `search.columns`.
 *
 * @return
 * The filtering rules, or `undefined` to not filter the rows by the search.
 */
export type SearchRulesCallback = (
    this: Grid,
    text: string,
    columnIds: string[]
) => AdvancedFilteringOptions | undefined;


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

    merge(true, defaultOptions, {
        lang: {
            accessibility: {
                search: {
                    announcements: {
                        searchApplied: 'Search applied for {value}. ' +
                            '{rowsCount} results found.',
                        searchCleared: 'Search cleared. ' +
                            '{rowsCount} results found.'
                    }
                }
            },
            search: 'Search'
        }
    });

    addEvent(GridClass, 'afterRenderViewport', renderInput);
    addEvent(GridClass, 'getFilterConditions', onGetFilterConditions);
    addEvent(GridClass, 'processUpdateDiff', onProcessUpdateDiff);
}

/**
 * Adds the search condition to the filter conditions. Providers without a
 * local data table, e.g. the remote one, only get the search text through
 * `querying.search`.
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
    const { columnPolicy, dataProvider, options = {}, querying } = this;
    const { columnDefaults, data, header, search = {} } = options;

    const text = querying.search = getSearchText(search);
    const table = (
        hasDataTableProvider(dataProvider) &&
        dataProvider.getDataTable()
    );

    if (!text || !table) {
        return;
    }

    const columnIds = search.columns || columnPolicy.getColumnsForRender(
        this.getColumnIds(header || [], false),
        data?.autogenerateColumns !== false,
        columnPolicy.getAvailableSourceColumnIds() || [],
        options.columns?.map((column): string => column.id)
    ).filter((id): boolean => (
        columnPolicy.getIndividualColumnOptions(id)?.dataType ??
            columnDefaults?.dataType
    ) !== 'datetime');

    const condition = mapGroup(this, table, (
        search.getRules ?
            search.getRules.call(this, text, columnIds) :
            {
                rules: text.split(/\s+/).map(
                    (value): AdvancedFilteringGroup => ({
                        logic: 'or',
                        rules: columnIds.map(
                            (columnId): AdvancedFilteringRule => ({
                                columnId,
                                operator: 'contains',
                                value
                            })
                        )
                    })
                )
            }
    ) || {});

    if (condition) {
        e.conditions.push(condition);
    }
}

/**
 * Returns the trimmed search value, or an empty string when it is shorter
 * than `search.minLength`.
 *
 * @param search
 * Search options.
 */
function getSearchText(search: SearchOptions = {}): string {
    const text = (search.value || '').trim();

    return text.length < (search.minLength || 0) ? '' : text;
}

/**
 * Applies the value typed in the search input and announces the number of
 * the found rows.
 *
 * @param grid
 * Grid instance.
 *
 * @param value
 * Value of the search input.
 */
async function applyInputValue(grid: Grid, value: string): Promise<void> {
    await grid.update({ search: { value } });

    const { accessibility, dataProvider, options } = grid;
    const announcementsLang =
        options?.lang?.accessibility?.search?.announcements;

    if (
        accessibility &&
        dataProvider &&
        options?.accessibility?.announcements?.filtering
    ) {
        const text = getSearchText(options.search);

        accessibility.announce(formatText(
            (
                text ?
                    announcementsLang?.searchApplied :
                    announcementsLang?.searchCleared
            ) || '',
            {
                value: text,
                rowsCount: await dataProvider.getPrePaginationRowCount()
            }
        ));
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
    const { captionElement, contentWrapper, dataProvider, options } = this;
    const label = options?.lang?.search || '';

    delete this.searchInput;

    if (!options?.search?.enabled || !contentWrapper) {
        return;
    }

    const input = this.searchInput = makeHTMLElement<HTMLInputElement>(
        'input',
        {
            className: joinClassNames(
                Globals.getClassName('input'),
                Globals.classNamePrefix + 'search'
            )
        }
    );
    let timeout: number | undefined;

    input.type = 'search';
    input.value = options.search.value || '';
    input.placeholder = label;
    input.setAttribute('aria-label', label);
    input.addEventListener('input', (): void => {
        const {
            debounce = dataProvider?.filterDebounce,
            minLength = 0
        } = this.options?.search || {};

        clearTimeout(timeout);

        // Input shorter than `minLength` clears the search right away.
        timeout = setTimeout((): void => {
            if (input.isConnected) {
                void applyInputValue(this, input.value);
            }
        }, input.value.length < minLength ? 0 : debounce);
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

declare module '../../Core/Accessibility/A11yOptions' {
    interface LangAccessibilityOptions {
        /**
         * Language options for the accessibility descriptions in search.
         */
        search?: {
            /**
             * The announcements after a search typed in the search input,
             * enabled with `accessibility.announcements.filtering`.
             */
            announcements?: {
                /**
                 * The message when the search was applied.
                 *
                 * @default 'Search applied for {value}. {rowsCount} results found.'
                 */
                searchApplied?: string;

                /**
                 * The message when the search was cleared.
                 *
                 * @default 'Search cleared. {rowsCount} results found.'
                 */
                searchCleared?: string;
            };
        };
    }
}

declare module '../../Core/Querying/QueryingController' {
    export default interface QueryingController {
        /**
         * The search text sent to the remote server, trimmed, or empty when
         * shorter than `search.minLength`.
         */
        search?: string;
    }
}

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
         * The placeholder and label of the search input.
         *
         * @default 'Search'
         */
        search?: string;
    }

    interface Options {
        /**
         * The search options for the grid, filtering the rows by text across
         * columns.
         *
         * @sample grid-pro/options/search Search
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
