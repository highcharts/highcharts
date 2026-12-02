/* *
 *
 *  Remote Data Provider class
 *
 *  (c) 2020-2025 Highsoft AS
 *
 *  License: www.highcharts.com/license
 *
 *  !!!!!!! SOURCE GETS TRANSPILED BY TYPESCRIPT. EDIT TS FILE ONLY. !!!!!!!
 *
 *  Authors:
 *  - Dawid Draguła
 *
 * */

'use strict';


/* *
 *
 *  Imports
 *
 * */

import type { RemoteFetchCallbackResult } from './RemoteDataProvider';
import type { CellType as DataTableCellType } from '../../../Data/DataTable';
import type QueryingController from '../../Core/Querying/QueryingController';
import type { ColumnSortingOrder } from '../../Core/Options';

import { defined } from '../../../Shared/Utilities.js';
import T from '../../../Core/Templating.js';
const { format } = T;


/* *
 *
 *  Definitions
 *
 * */

/**
 * Mapping from Grid filter operators to standard API filter conditions.
 */
const filterOperatorMap: Record<string, string> = {
    '==': 'equals',
    '===': 'equals',
    '!=': 'doesNotEqual',
    '!==': 'doesNotEqual',
    '>': 'greaterThan',
    '>=': 'greaterThanOrEqualTo',
    '<': 'lessThan',
    '<=': 'lessThanOrEqualTo',
    contains: 'contains',
    notContains: 'doesNotContain',
    startsWith: 'beginsWith',
    endsWith: 'endsWith',
    empty: 'empty',
    notEmpty: 'notEmpty',
    'in': 'anyOf',
    notIn: 'noneOf'
};

/**
 * Recursively extracts filter conditions from the Grid's FilterCondition
 * structure into an array of API filter conditions. A group with another
 * logic than its parent becomes a nested entry, so that the array stays flat
 * when all the conditions are combined with `and`.
 *
 * @param condition
 * The filter condition from the Grid's filtering modifier.
 *
 * @param filterColumns
 * The array to accumulate filter conditions into.
 *
 * @param logic
 * The logic combining the conditions of the array.
 *
 * @returns
 * The accumulated filter conditions array.
 */
function extractFilterConditions(
    condition: FilterConditionLike | undefined,
    filterColumns: ApiFilterItem[] = [],
    logic = 'and'
): ApiFilterItem[] {
    if (!condition) {
        return filterColumns;
    }

    const { operator } = condition;

    if (operator === 'and' || operator === 'or') {
        const columns = operator === logic ? filterColumns : [];

        for (const subCondition of condition.conditions || []) {
            extractFilterConditions(subCondition, columns, operator);
        }

        if (columns !== filterColumns && columns.length) {
            filterColumns.push(
                columns.length > 1 ? { logic: operator, columns } : columns[0]
            );
        }
    } else if (condition.columnId || condition.condition?.columnId) {
        const conditionToUse = condition.columnId ?
            condition : (condition.condition as FilterConditionLike);
        let key = conditionToUse.operator;

        if (condition.operator === 'not') {
            key = condition.operator +
                conditionToUse.operator.charAt(0).toUpperCase() +
                conditionToUse.operator.slice(1);
        }

        const mapped = filterOperatorMap[key] || key;

        if (conditionToUse.columnId) {
            filterColumns.push({
                id: conditionToUse.columnId,
                condition: mapped,
                value: conditionToUse.value
            });
        }
    }

    return filterColumns;
}

/**
 * Returns the active sortings from the query state.
 *
 * @param state
 * The query state.
 *
 * @returns
 * The active sortings.
 */
const getActiveSortings = (state: QueryState): ActiveSorting[] => {
    const { currentSortings, currentSorting } = state.query.sorting;
    return (currentSortings ?? (currentSorting ? [currentSorting] : [])).filter(
        (sorting): sorting is ActiveSorting =>
            defined(sorting?.columnId) && defined(sorting.order)
    );
};

const defaultTemplateVariables: Record<
    string, (state: QueryState) => string
> = {
    page: (state: QueryState): string => (
        Math.floor(state.offset / (state.limit || 1)) + 1
    ).toFixed(),
    pageSize: (state: QueryState): string => state.limit.toFixed(),
    offset: (state: QueryState): string => state.offset.toFixed(),
    limit: (state: QueryState): string => state.limit.toFixed(),
    format: (): string => 'js',
    filter: (state: QueryState): string => {
        const filterColumns: ApiFilterItem[] = [];
        type ModifierWithCondition = {
            options?: { condition?: FilterConditionLike }
        };
        const filterCondition = (
            state.query.filtering.modifier as ModifierWithCondition
        )?.options?.condition;

        if (filterCondition) {
            extractFilterConditions(filterCondition, filterColumns);
        }

        if (!filterColumns.length) {
            return '';
        }

        return JSON.stringify({ columns: filterColumns });
    },
    sortBy: (state: QueryState): string => {
        const sortings = getActiveSortings(state);
        if (!sortings.length) {
            return '';
        }

        return sortings.map((sorting): string => sorting.columnId).join(',');
    },
    sortOrder: (state: QueryState): string => {
        const sortings = getActiveSortings(state);
        if (!sortings.length) {
            return '';
        }

        const sortOrders = sortings.map((sorting): string => sorting.order);
        const uniqueOrders = Array.from(new Set(sortOrders));

        return uniqueOrders.length === 1 ?
            uniqueOrders[0] :
            sortOrders.join(',');
    }
};

const defaultParseResponse = async (
    res: Response
): Promise<RemoteFetchCallbackResult> => {
    if (!res.ok) {
        let message = `DataSourceHelper: request failed with status ${
            res.status
        } ${res.statusText}`;
        try {
            const body = await res.text();
            if (body) {
                message += ` - ${body}`;
            }
        } catch {
            // Ignore response body parsing errors for error responses.
        }
        throw new Error(message);
    }
    const { data, meta } = await res.json();
    return {
        columns: data || {},
        totalRowCount: meta?.totalRowCount || 0,
        rowIds: meta?.rowIds,
        pageSize: meta?.pageSize
    };
};

/**
 * Builds a URL with query parameters for fetching data from the remote server.
 *
 * @param options
 * The options for building the URL.
 *
 * @param state
 * The query state containing the query, offset and limit.
 *
 * @returns
 * The complete URL string with all query parameters.
 */
export function buildUrl(
    options: DataSourceOptions,
    state: QueryState
): string {
    const { urlTemplate, templateVariables, omitEmpty } = options;

    const variables = {
        ...defaultTemplateVariables,
        ...templateVariables
    };

    const context: Record<string, string> = {};

    // Populate context with template variables in form of getter functions
    // so that only the variables that are actually used in the URL are
    // evaluated. A variable is a value, not a URL fragment, so an `&` or a
    // `#` a user typed into a filter must not add or cut query parameters.
    Object.keys(variables).forEach((key): void => {
        const value = variables[key];

        Object.defineProperty(context, key, {
            enumerable: true,
            get: (): string => encodeURIComponent(value(state))
        });
    });

    const res = format(urlTemplate, context);

    if (omitEmpty ?? true) {
        return res.replace(/&([^=&]+)=([^&]*)/g, (_, key, value): string => (
            value ? `&${key}=${value}` : ''
        ));
    }

    return res;
}

/**
 * Fetches data from the remote server using the data source options.
 *
 * @param options
 * The options for fetching data from the remote server.
 *
 * @param state
 * The query state containing the query, offset and limit.
 *
 * @returns
 * The fetched data.
 */
export async function dataSourceFetch(
    options: DataSourceOptions,
    state: QueryState
): Promise<RemoteFetchCallbackResult> {
    const {
        parseResponse = defaultParseResponse,
        fetchTimeout = 30000
    } = options;

    try {
        const url = buildUrl(options, state);
        const controller = fetchTimeout > 0 ? new AbortController() : null;
        const externalSignal = state.signal;
        let timeoutId: ReturnType<typeof setTimeout> | undefined;

        if (controller && externalSignal) {
            if (externalSignal.aborted) {
                controller.abort();
            } else {
                externalSignal.addEventListener('abort', (): void => {
                    controller.abort();
                }, { once: true });
            }
        }

        if (controller) {
            timeoutId = setTimeout((): void => {
                controller.abort();
            }, fetchTimeout);
        }

        try {
            const signal = controller?.signal ?? externalSignal;
            const res = signal ?
                await fetch(url, { signal }) :
                await fetch(url);

            const data = await parseResponse(res);

            return data;
        } finally {
            if (timeoutId) {
                clearTimeout(timeoutId);
            }
        }
    } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
            return {
                columns: {},
                totalRowCount: 0,
                rowIds: []
            };
        }
        // eslint-disable-next-line no-console
        console.error('Error fetching data from remote server.\n', err);
        return {
            columns: {},
            totalRowCount: 0,
            rowIds: []
        };
    }
}

/**
 * Fetches the unique values of a column from the remote server.
 *
 * @param options
 * The data source options, with `urlTemplate` set to the unique values URL
 * template.
 *
 * @param state
 * The query state used for the template variables.
 *
 * @param columnId
 * The id of the column, available as the `columnId` template variable.
 *
 * @returns
 * The `data` array of the response.
 */
export async function dataSourceFetchUniqueValues(
    options: DataSourceOptions,
    state: QueryState,
    columnId: string
): Promise<DataTableCellType[]> {
    const { fetchTimeout = 30000, templateVariables } = options,
        res = await fetch(buildUrl({
            ...options,
            templateVariables: {
                ...templateVariables,
                columnId: (): string => columnId
            }
        }, state), fetchTimeout > 0 ? {
            signal: AbortSignal.timeout(fetchTimeout)
        } : void 0);

    if (!res.ok) {
        throw new Error(
            `DataSourceHelper: request failed with status ${res.status}`
        );
    }

    return (await res.json()).data || [];
}


/* *
 *
 *  Declarations
 *
 * */

/**
 * Serialized configuration alternatively to `fetchCallback`.
 */
export interface DataSourceOptions {
    /**
     * The URL template to be used to fetch data from the remote server.
     * Available template variables:
     * - `page` - The current page number.
     * - `pageSize` - The current page size.
     * - `offset` - The current offset ((page - 1) * pageSize).
     * - `limit` - Alias to `pageSize`.
     * - `filter` - The filter conditions, as JSON with the `columns` array
     *   combined with `and`. Conditions combined with `or` are an entry with
     *   the `logic` and its own `columns` array.
     * - `sortBy` - The sort by conditions.
     * - `sortOrder` - The sort order.
     *
     * Example: `https://api.example.com/data?page={page}&pageSize={pageSize}`
     *
     * This list can be extended by adding custom template variables to the
     * `templateVariables` option.
     */
    urlTemplate: string;

    /**
     * The URL template to fetch the unique values of a column from the remote
     * server, e.g. for the value list of a set filter. Supports the `columnId`
     * variable and the custom `templateVariables`. The response is expected
     * to be JSON with the values in the `data` array.
     *
     * Example: `https://api.example.com/values?column={columnId}`
     */
    uniqueValuesUrlTemplate?: string;

    /**
     * Custom template variables to be replaced in the `urlTemplate`, extending
     * or overriding the built-in set (`page`, `pageSize`, `offset`, `limit`,
     * `filter`, `sortBy`, `sortOrder`). Each entry is a function that receives
     * the current `QueryState` and returns the string value to substitute.
     */
    templateVariables?: Record<string, (state: QueryState) => string>;

    /**
     * If `true`, empty query parameters are omitted from the URL.
     * @default true
     */
    omitEmpty?: boolean;

    /**
     * Callback to parse the response from the remote server into a
     * `RemoteFetchCallbackResult` object with the following fields:
     *
     * - `columns` *(required)* — column data keyed by column ID, where each
     *   value is an array of cell values for the fetched rows.
     *
     * - `totalRowCount` *(required)* — total number of rows available on the
     *   server for the current query (used to calculate page count and
     *   scrollbar size).
     *
     * - `rowIds` *(optional)* — stable identifiers for the fetched rows.
     *   When omitted, the Grid assigns sequential numeric IDs starting from
     *   `offset`.
     *
     * - `pageSize` *(optional)* — effective page size used by the backend for
     *   this response. Return this when the server can clamp or otherwise
     *   adjust the requested page size so the Grid can keep chunk indexing
     *   aligned with the actual response.
     */
    parseResponse?: (res: Response) => Promise<RemoteFetchCallbackResult>;

    /**
     * Timeout (ms) for the remote request. Set to 0 to disable.
     * @default 30000
     */
    fetchTimeout?: number;
}

export interface QueryState {
    query: QueryingController;
    offset: number;
    limit: number;
    signal?: AbortSignal;
}

/**
 * A single filter condition for the API.
 */
interface ApiFilterCondition {
    id: string;
    condition: string;
    value: unknown;
}

/**
 * A group of filter conditions for the API, combined with its logic.
 */
interface ApiFilterGroup {
    logic: string;
    columns: ApiFilterItem[];
}

/**
 * A filter condition or a group of them for the API.
 */
type ApiFilterItem = ApiFilterCondition | ApiFilterGroup;

/**
 * Internal interface for filter condition structure.
 */
interface FilterConditionLike {
    operator: string;
    columnId?: string;
    value?: unknown;
    condition?: FilterConditionLike;
    conditions?: FilterConditionLike[];
}

/**
 * Internal interface for active sorting structure.
 */
type ActiveSorting = {
    columnId: string;
    order: Exclude<ColumnSortingOrder, null>;
};
