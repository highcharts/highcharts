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

import type {
    RowObject as RowObjectType,
    Column as DataTableColumnType,
    CellType as DataTableCellType
} from '../../../Data/DataTable';
import type { DataProviderOptions, RowId } from '../../Core/Data/DataProvider';
import type { ColumnDataType } from '../../Core/Table/Column';
import type QueryingController from '../../Core/Querying/QueryingController';
import type { DataSourceOptions } from './DataSourceHelper';

import { DataProvider } from '../../Core/Data/DataProvider.js';
import DataProviderRegistry from '../../Core/Data/DataProviderRegistry.js';
import { createQueryFingerprint } from './QuerySerializer.js';
import {
    dataSourceFetch,
    dataSourceFetchUniqueValues
} from './DataSourceHelper.js';


/* *
 *
 *  Class
 *
 * */

/**
 * Remote data provider for the Grid.
 *
 * Fetches tabular data from a remote API in chunks and exposes it through the
 * standard `DataProvider` interface used by the Grid viewport.
 *
 * - Caches fetched chunks (optionally with an LRU eviction policy).
 * - Deduplicates concurrent requests for the same chunk.
 * - Uses a query fingerprint to invalidate caches when the query changes.
 */
export class RemoteDataProvider extends DataProvider {


    /* *
     *
     *  Static Properties
     *
     * */

    private static readonly DEFAULT_CHUNK_SIZE: number = 50;


    /* *
     *
     *  Properties
     *
     * */

    public readonly options!: RemoteDataProviderOptions;

    /**
     * Debounces typed filter input by default, so the server isn't queried on
     * every keystroke.
     * @internal
     */
    public readonly filterDebounce: number = 300;

    /**
     * Total row count before pagination (from API metadata `totalRowCount`).
     */
    private prePaginationRowCount: number | null = null;

    /**
     * Current row count after pagination (actual rows returned in the chunk).
     * When pagination is disabled, this equals prePaginationRowCount.
     */
    private rowCount: number | null = null;

    /**
     * Array of column IDs that have been fetched from the remote server.
     */
    private columnIds: string[] | null = null;

    /**
     * Cached chunks are used to store the data for the chunks that have been
     * fetched from the remote server.
     */
    private dataChunks: Map<number, DataChunk> | null = null;

    /**
     * Pending chunks are used to deduplicate concurrent requests for the same
     * chunk.
     */
    private pendingChunks: Map<number, PendingChunkRequest> | null = null;

    /**
     * Reverse lookup map from rowId to { offset, localIndex } for O(1)
     * lookup in getRowIndex.
     */
    private rowIdToChunkInfo: Map<RowId, {
        offset: number;
        localIndex: number;
    }> | null = null;

    /**
     * Effective chunk size reported by the backend for the current query.
     * When defined, it takes precedence over the configured chunk size.
     */
    private effectiveChunkSize: number | null = null;

    /**
     * Epoch used to invalidate stale in-flight requests when the chunk layout
     * changes (for example when the backend clamps the requested page size).
     */
    private chunkLayoutEpoch = 0;

    /**
     * Fingerprint of the last applied query; used to avoid clearing caches
     * when the query did not actually change.
     */
    private lastQueryFingerprint: string | null = null;

    /**
     * Epoch used to invalidate stale in-flight requests when the query changes.
     */
    private requestEpoch = 0;

    /**
     * Abort controllers for in-flight requests (latest-only policy).
     */
    private pendingControllers: Set<AbortController> = new Set();

    /**
     * Unique values requests, cached per column until a value is edited.
     */
    private uniqueValues: Map<string, Promise<DataTableCellType[]>> =
        new Map();

    /**
     * Whether the positional row id warning was already emitted.
     */
    private warnedPositionalIds = false;

    /**
     * Returns the configured chunk size for the current query.
     * When pagination is enabled, one chunk always equals one page.
     */
    private get configuredChunkSize(): number {
        const pagination = this.querying.pagination;

        // When pagination is enabled, chunk size = page size
        if (pagination.enabled) {
            return pagination.currentPageSize;
        }

        return this.options.chunkSize ?? RemoteDataProvider.DEFAULT_CHUNK_SIZE;
    }

    /**
     * Returns the effective chunk size used for index calculations.
     */
    private get activeChunkSize(): number {
        if (this.querying.pagination.enabled) {
            return this.querying.pagination.currentPageSize;
        }

        return this.effectiveChunkSize ?? this.configuredChunkSize;
    }


    /* *
     *
     *  Methods
     *
     * */

    private get requestPolicy(): 'latest' | 'all' {
        return this.options.requestPolicy ?? 'latest';
    }

    private abortPendingRequests(): void {
        for (const controller of this.pendingControllers) {
            controller.abort();
        }
        this.pendingControllers.clear();
    }

    /**
     * Warns once that row ids are being derived from row positions.
     *
     * Positional ids only identify a row within the current query result, so
     * any feature keyed by row id - selection, pinning, tree view expansion -
     * silently follows a different row once the data is sorted or filtered.
     *
     * @param idColumn
     * The configured `idColumn`, when the response did not contain it.
     */
    private warnPositionalIds(idColumn?: string): void {
        if (this.warnedPositionalIds) {
            return;
        }

        this.warnedPositionalIds = true;

        // eslint-disable-next-line no-console
        console.warn(
            'Highcharts Grid: ' + (
                idColumn ?
                    'the response does not contain the configured `idColumn` ' +
                    `("${idColumn}"), so row ids are derived from row ` +
                    'positions.' :
                    'row ids are derived from row positions, because no ' +
                    '`data.idColumn` is set and the response contains no ' +
                    '`rowIds`.'
            ) + ' Row ids then only hold within the current query result, so ' +
            'sorting or filtering moves row selection, row pinning and tree ' +
            'view state onto different rows.'
        );
    }

    private async getChunkForRowIndex(rowIndex: number): Promise<DataChunk> {
        // When pagination enabled, all rows for current page are in chunk 0
        // When disabled, calculate chunk from global index
        if (this.querying.pagination.enabled) {
            return await this.fetchChunk(0);
        }

        const chunkIndex = Math.floor(rowIndex / this.activeChunkSize);
        return await this.fetchChunk(chunkIndex);
    }

    /**
     * Gets the chunk index for a given row index.
     * When pagination is enabled, all rows are in chunk 0.
     *
     * @param rowIndex
     * The row index passed from the grid.
     *
     * @returns
     * The chunk index.
     */
    private getChunkIndexForRow(rowIndex: number): number {
        if (this.querying.pagination.enabled) {
            return 0;
        }
        return Math.floor(rowIndex / this.activeChunkSize);
    }

    /**
     * Gets the local index within the cached chunk data.
     * When pagination is enabled, rowIndex is already 0-based within the page.
     * When disabled, need to calculate offset within the chunk.
     *
     * @param rowIndex
     * The row index passed from the grid.
     *
     * @param chunk
     * The data chunk containing the row. Optional, used to optimize index
     *
     * @returns
     * The local index within the chunk.
     */
    private getLocalIndexInChunk(
        rowIndex: number,
        chunk?: DataChunk
    ): number {
        // When pagination enabled, rowIndex is already page-relative
        if (this.querying.pagination.enabled) {
            return rowIndex;
        }

        return rowIndex - (
            chunk?.offset ??
            this.getChunkIndexForRow(rowIndex) * this.activeChunkSize
        );
    }

    /**
     * Clears cached chunk data and reverse lookup maps.
     */
    private clearChunkCache(): void {
        this.dataChunks = null;
        this.pendingChunks = null;
        this.rowIdToChunkInfo = null;
    }

    /**
     * Adopts the effective chunk size reported by the backend for the current
     * query and invalidates chunk caches that were built with the previous
     * layout.
     *
     * @param chunkSize
     * The chunk size confirmed by the backend.
     */
    private adoptEffectiveChunkSize(chunkSize: number): void {
        if (
            this.querying.pagination.enabled ||
            this.effectiveChunkSize === chunkSize
        ) {
            return;
        }

        this.effectiveChunkSize = chunkSize;
        this.chunkLayoutEpoch++;

        if (this.requestPolicy === 'latest') {
            this.abortPendingRequests();
        }

        this.clearChunkCache();
    }

    /**
     * Evicts the least recently used chunk if the cache limit is reached.
     * Also cleans up the reverse lookup map for evicted rowIds.
     */
    private evictLRUChunkIfNeeded(): void {
        const { chunksLimit } = this.options;

        if (
            !chunksLimit ||
            !this.dataChunks ||
            this.dataChunks.size < chunksLimit
        ) {
            return;
        }

        // Get the first (oldest/LRU) chunk
        const oldestKey = this.dataChunks.keys().next().value;
        if (oldestKey === void 0) {
            return;
        }

        const oldestChunk = this.dataChunks.get(oldestKey);

        // Clean up reverse lookup map for evicted chunk's rowIds
        if (oldestChunk && this.rowIdToChunkInfo) {
            for (const rowId of oldestChunk.rowIds) {
                this.rowIdToChunkInfo.delete(rowId);
            }
        }

        this.dataChunks.delete(oldestKey);
    }

    /**
     * Fetches a chunk from the remote server and caches it.
     * Deduplicates concurrent requests for the same chunk.
     *
     * @param chunkIndex
     * The index of the chunk to fetch.
     *
     * @returns
     * The cached chunk.
     */
    private async fetchChunk(chunkIndex: number): Promise<DataChunk> {
        if (!this.dataChunks) {
            this.dataChunks = new Map();
        }

        // Check if chunk is already cached (with LRU update)
        const existingChunk = this.dataChunks.get(chunkIndex);
        if (existingChunk) {
            // Move to end (most recently used) by re-inserting
            this.dataChunks.delete(chunkIndex);
            this.dataChunks.set(chunkIndex, existingChunk);
            return existingChunk;
        }

        // Check if there's already a pending request for this chunk
        if (!this.pendingChunks) {
            this.pendingChunks = new Map();
        }

        const pendingRequest = this.pendingChunks.get(chunkIndex);
        if (pendingRequest) {
            if (
                pendingRequest.requestEpoch === this.requestEpoch &&
                pendingRequest.chunkLayoutEpoch === this.chunkLayoutEpoch
            ) {
                // Return the existing pending request to avoid
                // duplicate fetches
                return pendingRequest.promise;
            }

            this.pendingChunks.delete(chunkIndex);
        }

        // Start a new fetch
        const requestEpoch = this.requestEpoch;
        const chunkLayoutEpoch = this.chunkLayoutEpoch;
        const controller = this.requestPolicy === 'latest' ?
            new AbortController() :
            null;
        if (controller) {
            this.pendingControllers.add(controller);
        }
        let requestOffset = 0;
        // eslint-disable-next-line prefer-const
        let pendingChunkRequest: PendingChunkRequest | undefined;
        const fetchPromise = (async (): Promise<DataChunk> => {
            try {
                const pagination = this.querying.pagination;
                let limit: number;

                if (pagination.enabled) {
                    // When pagination is enabled, fetch the current page
                    requestOffset = (pagination.currentPage - 1) *
                        pagination.currentPageSize;
                    limit = pagination.currentPageSize;
                } else {
                    // Standard chunking
                    requestOffset = chunkIndex * this.activeChunkSize;
                    limit = this.activeChunkSize;
                }

                let result: RemoteFetchCallbackResult;

                const { fetchCallback, dataSource } = this.options;
                if (fetchCallback) {
                    result = await fetchCallback.call(
                        this,
                        this.querying,
                        requestOffset,
                        limit,
                        controller?.signal
                    );
                } else if (dataSource) {
                    result = await dataSourceFetch(dataSource, {
                        query: this.querying,
                        offset: requestOffset,
                        limit,
                        signal: controller?.signal
                    });
                } else {
                    throw new Error(
                        'RemoteDataProvider: Either `dataSource` or ' +
                        '`fetchCallback` must be provided in options.'
                    );
                }

                if (
                    requestEpoch !== this.requestEpoch ||
                    chunkLayoutEpoch !== this.chunkLayoutEpoch ||
                    controller?.signal.aborted
                ) {
                    return {
                        index: chunkIndex,
                        offset: requestOffset,
                        data: {},
                        rowIds: []
                    };
                }

                if (
                    !pagination.enabled &&
                    typeof result.pageSize === 'number' &&
                    isFinite(result.pageSize) &&
                    result.pageSize > 0 &&
                    result.pageSize !== this.activeChunkSize
                ) {
                    const effectiveChunkSize = Math.floor(result.pageSize);
                    const expectedOffset = chunkIndex * effectiveChunkSize;

                    this.adoptEffectiveChunkSize(effectiveChunkSize);

                    if (requestOffset !== expectedOffset) {
                        return await this.fetchChunk(chunkIndex);
                    }
                }

                this.columnIds = Object.keys(result.columns);
                this.prePaginationRowCount = result.totalRowCount;

                // Calculate actual row count from returned data
                const firstColumn = result.columns[this.columnIds[0]];
                const chunkRowCount = firstColumn ? firstColumn.length : 0;

                // When pagination enabled: rowCount = actual rows on page
                // When disabled: rowCount = prePaginationRowCount (same value)
                if (pagination.enabled) {
                    this.rowCount = chunkRowCount;
                } else {
                    this.rowCount = result.totalRowCount;
                }

                const idColId = this.options.idColumn;
                let idColumn;
                if (idColId) {
                    idColumn = result.columns[idColId] as RowId[] | undefined;
                }
                if (!idColumn) {
                    idColumn = result.rowIds;
                }
                if (!idColumn) {
                    this.warnPositionalIds(idColId);
                    idColumn = Array.from(
                        { length: chunkRowCount },
                        (_, i): number => i + requestOffset
                    );
                }

                const chunk: DataChunk = {
                    index: chunkIndex,
                    offset: requestOffset,
                    data: result.columns,
                    rowIds: idColumn
                };

                if (!this.dataChunks) {
                    this.dataChunks = new Map();
                }

                // Evict LRU chunk if limit is reached
                this.evictLRUChunkIfNeeded();

                // DataChunks guaranteed to exist (checked at start)
                this.dataChunks?.set(chunkIndex, chunk);

                // Populate reverse lookup map for getRowIndex
                if (!this.rowIdToChunkInfo) {
                    this.rowIdToChunkInfo = new Map();
                }
                for (let i = 0; i < chunk.rowIds.length; i++) {
                    this.rowIdToChunkInfo.set(chunk.rowIds[i], {
                        offset: chunk.offset,
                        localIndex: i
                    });
                }

                return chunk;
            } catch (err: unknown) {
                if (
                    controller?.signal.aborted ||
                    (err instanceof DOMException && err.name === 'AbortError')
                ) {
                    return {
                        index: chunkIndex,
                        offset: requestOffset,
                        data: {},
                        rowIds: []
                    };
                }
                // eslint-disable-next-line no-console
                console.error('Error fetching data from remote server.\n', err);
                return {
                    index: chunkIndex,
                    offset: requestOffset,
                    data: {},
                    rowIds: []
                };
            } finally {
                // Remove from pending requests when done (success or error)
                if (
                    pendingChunkRequest &&
                    this.pendingChunks?.get(chunkIndex) === pendingChunkRequest
                ) {
                    this.pendingChunks.delete(chunkIndex);
                }
                if (controller) {
                    this.pendingControllers.delete(controller);
                }
            }
        })();

        // Store the pending request
        pendingChunkRequest = {
            requestEpoch,
            chunkLayoutEpoch,
            promise: fetchPromise
        };
        this.pendingChunks.set(chunkIndex, pendingChunkRequest);

        return fetchPromise;
    }

    public override async getColumnIds(): Promise<string[]> {
        if (this.columnIds) {
            return Promise.resolve(this.columnIds);
        }
        // Fetch first chunk to get columnIds
        await this.fetchChunk(0);
        return this.columnIds ?? [];
    }


    public override async getRowId(
        rowIndex: number
    ): Promise<RowId | undefined> {
        const chunk = await this.getChunkForRowIndex(rowIndex);
        const localIndex = this.getLocalIndexInChunk(rowIndex, chunk);

        if (localIndex < chunk.rowIds.length) {
            return chunk.rowIds[localIndex];
        }

        return void 0;
    }

    public override getRowIndex(
        rowId: RowId
    ): Promise<number | undefined> {
        // Check reverse lookup map (O(1))
        const info = this.rowIdToChunkInfo?.get(rowId);
        if (info) {
            if (this.querying.pagination.enabled) {
                // When pagination is enabled, return page-relative index
                return Promise.resolve(info.localIndex);
            }
            return Promise.resolve(info.offset + info.localIndex);
        }

        // Not found in cached chunks - return undefined
        // (the chunk containing this rowId hasn't been fetched yet)
        return Promise.resolve(void 0);
    }

    public override async getRowObject(
        rowIndex: number
    ): Promise<RowObjectType | undefined> {
        // Ensure the chunk is fetched and cached
        await this.getChunkForRowIndex(rowIndex);

        // Return from cache
        return this.getRowObjectFromCache(rowIndex);
    }

    public override async getPrePaginationRowCount(): Promise<number> {
        if (this.prePaginationRowCount !== null) {
            return this.prePaginationRowCount;
        }
        // Fetch first chunk to get row count from API metadata
        await this.fetchChunk(0);
        return this.prePaginationRowCount ?? 0;
    }

    public override async getRowCount(): Promise<number> {
        if (this.rowCount !== null) {
            return this.rowCount;
        }
        // Fetch first chunk to get row count
        await this.fetchChunk(0);
        return this.rowCount ?? 0;
    }

    /**
     * Returns the unique values of a column from `fetchUniqueValuesCallback`
     * or `dataSource.uniqueValuesUrlTemplate`, or an empty array when neither
     * is set. A failed request is not cached.
     *
     * @param columnId
     * The id of the column in the data source.
     */
    public override getUniqueValues(
        columnId: string
    ): Promise<DataTableCellType[]> {
        const { dataSource, fetchUniqueValuesCallback } = this.options;
        let values = this.uniqueValues.get(columnId);

        if (!values) {
            if (fetchUniqueValuesCallback) {
                values = (async (): Promise<DataTableCellType[]> =>
                    fetchUniqueValuesCallback.call(this, columnId)
                )();
            } else if (dataSource?.uniqueValuesUrlTemplate) {
                values = dataSourceFetchUniqueValues({
                    ...dataSource,
                    urlTemplate: dataSource.uniqueValuesUrlTemplate
                }, { query: this.querying, offset: 0, limit: 0 }, columnId);
            } else {
                return Promise.resolve([]);
            }

            values = values['catch']((err: unknown): DataTableCellType[] => {
                this.uniqueValues.delete(columnId);
                // eslint-disable-next-line no-console
                console.error(
                    'Error fetching unique values from remote server.\n',
                    err
                );
                return [];
            });
            this.uniqueValues.set(columnId, values);
        }

        return values;
    }

    public override async getValue(
        columnId: string,
        rowIndex: number
    ): Promise<DataTableCellType> {
        // Get the chunk containing this row
        const chunk = await this.getChunkForRowIndex(rowIndex);

        // Calculate local index within the chunk.
        // When pagination is enabled, rowIndex is already page-relative.
        // When disabled, need to calculate from global index.
        const localIndex = this.getLocalIndexInChunk(rowIndex, chunk);

        // Get the column from chunk data
        const column = chunk.data[columnId];
        if (!column || localIndex >= column.length) {
            return null;
        }

        return column[localIndex];
    }

    public override async setValue(
        value: DataTableCellType,
        columnId: string,
        rowId: RowId
    ): Promise<void> {
        const { setValueCallback } = this.options;

        if (!setValueCallback) {
            throw new Error(
                'The `setValueCallback` option is not defined.'
            );
        }

        try {
            await setValueCallback.call(
                this,
                columnId,
                rowId,
                value
            );

            this.lastQueryFingerprint = null;
            this.uniqueValues.clear();

            // TODO(optim): Can be optimized by checking if the value was
            // changed in the specific, queried column.

            await this.applyQuery();
        } catch (err: unknown) {
            const prefix = 'Error persisting value to remote server.';
            if (err instanceof Error) {
                err.message = err.message ?
                    `${prefix} ${err.message}` :
                    prefix;
                throw err;
            }
            throw new Error(`${prefix} ${String(err)}`);
        }
    }

    /**
     * Gets a row object from the local cache without fetching.
     * Returns undefined if the row is not cached.
     *
     * @param rowIndex
     * The row index as passed from the grid.
     *
     * @returns
     * The row object or undefined if not in cache.
     */
    private getRowObjectFromCache(rowIndex: number): RowObjectType | undefined {
        if (!this.dataChunks || !this.columnIds) {
            return;
        }

        const chunkIndex = this.getChunkIndexForRow(rowIndex);
        const chunk = this.dataChunks.get(chunkIndex);

        if (!chunk) {
            return;
        }

        const localIndex = this.getLocalIndexInChunk(rowIndex, chunk);
        const rowObject: RowObjectType = {};

        for (const columnId of this.columnIds) {
            const column = chunk.data[columnId];
            rowObject[columnId] = (column && localIndex < column.length) ?
                column[localIndex] : null;
        }

        return rowObject;
    }

    public override async getColumnDataType(
        columnId: string
    ): Promise<ColumnDataType> {
        const chunk = await this.getChunkForRowIndex(0);
        const column = chunk.data[columnId];
        if (!column) {
            return 'string';
        }

        if (!Array.isArray(column)) {
            // Typed array
            return 'number';
        }

        return DataProvider.assumeColumnDataType(column.slice(0, 30), columnId);
    }

    public override async applyQuery(): Promise<void> {
        const fingerprint = createQueryFingerprint(this.querying);
        if (this.lastQueryFingerprint === fingerprint) {
            return;
        }
        this.lastQueryFingerprint = fingerprint;
        this.requestEpoch++;
        if (this.requestPolicy === 'latest') {
            this.abortPendingRequests();
        }

        // Clear cached chunks when query changes.
        this.clearChunkCache();
        this.columnIds = null;
        this.prePaginationRowCount = null;
        this.rowCount = null;
        this.effectiveChunkSize = null;
        this.chunkLayoutEpoch++;

        // When pagination is enabled, update the total items count
        // for the pagination controller (used to calculate total pages).
        if (this.querying.pagination.enabled) {
            const totalCount = await this.getPrePaginationRowCount();
            this.querying.pagination.totalItemsCount = totalCount;
        }
    }

    public override destroy(): void {
        this.abortPendingRequests();
        this.clearChunkCache();
        this.uniqueValues.clear();
        this.columnIds = null;
        this.prePaginationRowCount = null;
        this.rowCount = null;
        this.lastQueryFingerprint = null;
        this.requestEpoch++;
        this.effectiveChunkSize = null;
        this.chunkLayoutEpoch++;
    }
}

export interface RemoteFetchCallbackResult {
    /**
     * Column data keyed by column ID, where each value is an array of cell
     * values for the fetched rows.
     */
    columns: Record<string, DataTableColumnType>;

    /**
     * Total number of rows available on the server for the current query.
     * Used to calculate page count and scrollbar size.
     */
    totalRowCount: number;

    /**
     * Stable identifiers for the fetched rows. When omitted, the Grid assigns
     * sequential numeric IDs starting from `offset`.
     */
    rowIds?: RowId[];

    /**
     * Effective page size used by the backend for the returned chunk.
     * Return this when the server can clamp or otherwise adjust the requested
     * page size so the Grid can keep chunk indexing aligned.
     */
    pageSize?: number;
}

export interface DataChunk {
    index: number;
    offset: number;
    data: Record<string, DataTableColumnType>;
    rowIds: RowId[];
}

interface PendingChunkRequest {
    requestEpoch: number;
    chunkLayoutEpoch: number;
    promise: Promise<DataChunk>;
}

export interface RemoteDataProviderOptions extends DataProviderOptions {
    /**
     * The remote data provider type.
     *
     * @default 'remote'
     */
    providerType: 'remote';

    /**
     * Serialized data source configuration, alternatively to `fetchCallback`.
     *
     * @sample grid-pro/demo/serverside-data
     *         Server-side data source
     */
    dataSource?: DataSourceOptions;

    /**
     * Custom callback to fetch data from the remote server. Has higher priority
     * than `dataSource`.
     *
     * @param query
     * The current query state (sorting, filtering, pagination).
     *
     * @param offset
     * Zero-based index of the first row to fetch.
     *
     * @param limit
     * Number of rows to fetch.
     *
     * @param signal
     * Abort signal that fires when the request is superseded by a newer one.
     *
     * @returns
     * A `RemoteFetchCallbackResult` with `columns`, `totalRowCount`, and
     * optionally `rowIds` and `pageSize`. See `RemoteFetchCallbackResult` for
     * field descriptions.
     *
     * @sample grid-pro/options/remote-fetch-callback
     *         Remote fetch callback
     */
    fetchCallback?: (
        this: RemoteDataProvider,
        query: QueryingController,
        offset: number,
        limit: number,
        signal?: AbortSignal
    ) => Promise<RemoteFetchCallbackResult>;

    /**
     * Custom callback to fetch the unique values of a column from the remote
     * server, e.g. for the value list of a set filter. Has higher priority
     * than `dataSource.uniqueValuesUrlTemplate`. The values are cached per
     * column until a cell value is edited.
     *
     * @param columnId
     * The id of the column in the data source.
     *
     * @returns
     * The unique values of the column.
     */
    fetchUniqueValuesCallback?: (
        this: RemoteDataProvider,
        columnId: string
    ) => Promise<DataTableCellType[]>;

    /**
     * Callback to persist value changes to the remote server. If not provided,
     * cell value editing will not be possible.
     *
     * The callback receives the column ID, row ID and value to set.
     */
    setValueCallback?: (
        this: RemoteDataProvider,
        columnId: string,
        rowId: RowId,
        value: DataTableCellType
    ) => Promise<void>;

    /**
     * The number of rows to fetch per chunk.
     */
    chunkSize?: number;

    /**
     * Maximum number of chunks to keep in memory. When exceeded, the least
     * recently used (LRU) chunk is evicted. If not set, all chunks are kept.
     */
    chunksLimit?: number;

    /**
     * Request policy for rapid query changes. `latest` aborts or ignores
     * in-flight requests so only the final query updates the cache.
     * @default 'latest'
     */
    requestPolicy?: 'latest' | 'all';

    /**
     * The column ID that contains the stable, unique row IDs. If not
     * provided, the row IDs will be extracted from the `result.rowIds` property
     * if available. If `result.rowIds` is also not defined, the row IDs will
     * default to the indices of the rows in their display order.
     */
    idColumn?: string;
}

declare module '../../Core/Data/DataProviderType' {
    interface DataProviderTypeRegistry {
        remote: typeof RemoteDataProvider;
    }
}

DataProviderRegistry.registerDataProvider('remote', RemoteDataProvider);
