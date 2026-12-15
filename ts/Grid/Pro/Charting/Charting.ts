/* *
 *
 *  Grid Charting class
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

import type Column from '../../Core/Table/Column';
import type HeaderCell from '../../Core/Table/Header/HeaderCell';
import type Grid from '../../Core/Grid';
import type DataTable from '../../../Data/DataTable';
import type { CellType as DataTableCellType } from '../../../Data/DataTable';
import type { AnyRecord } from '../../../Shared/Types';
import type { RowId } from '../../Core/Data/DataProvider';
import type { ChartColumn } from './ChartRecommender';
import type {
    BeforeChartCreateEvent,
    ChartingChartType,
    ChartingOptions,
    CreateChartOptions
} from './ChartingOptions';

import ChartPopup from './ChartPopup.js';
import { buildChartOptions, getSeriesType } from './ChartConfigBuilder.js';
import { recommend } from './ChartRecommender.js';
import { LocalDataProvider } from '../../Core/Data/LocalDataProvider.js';
import { sanitizeText } from '../../Core/GridUtils.js';
import {
    fireEvent,
    isNumber,
    isString,
    merge
} from '../../../Shared/Utilities.js';


/* *
 *
 *  Functions
 *
 * */

/**
 * Warns about a charting problem in the console.
 *
 * @param message
 * The warning message.
 */
function warn(message: string): void {
    // eslint-disable-next-line no-console
    console.warn('Grid charting: ' + message);
}


/**
 * Returns the display name of a column, resolved from its header options the
 * way the header cell renders it, as plain text. Unlike the header element,
 * it is there for columns that column virtualization has not rendered.
 *
 * @param column
 * The column.
 *
 * @return
 * The column name.
 */
function getColumnName(column: Column): string {
    const header = column.options.header;
    const value = header?.formatter?.call(column)?.toString() ||
        (isString(header?.format) ? column.format(header.format) : '');

    return (value && sanitizeText(value)) || column.id;
}

/**
 * Returns the indexes in the presentation table of the rows with the given
 * ids, in presentation order. Row ids are resolved like
 * `LocalDataProvider.getRowId`: the value in the `idColumn`, or the original
 * row index.
 *
 * @param dataTable
 * The presentation table.
 *
 * @param rowIds
 * The ids of the rows.
 *
 * @param idColumn
 * The id of the column holding the row ids, if any.
 *
 * @return
 * The row indexes.
 */
function getRowIndexes(
    dataTable: DataTable,
    rowIds: Array<RowId>,
    idColumn?: string
): Array<number> {
    const ids = new Set(rowIds);
    const idValues = idColumn ? dataTable.getColumn(idColumn) : void 0;
    const indexes: Array<number> = [];

    for (let i = 0, iEnd = dataTable.getRowCount(); i < iEnd; ++i) {
        const id = idValues ? idValues[i] : dataTable.getOriginalRowIndex(i);

        if ((isString(id) || isNumber(id)) && ids.has(id)) {
            indexes.push(i);
        }
    }

    return indexes;
}


/* *
 *
 *  Declarations
 *
 * */

/**
 * A chart that follows the Grid data.
 */
interface LiveChart {
    /**
     * The chart.
     */
    chart: AnyRecord;

    /**
     * The ids of the charted columns.
     */
    columns: Array<string>;

    /**
     * The ids of the charted rows, `'selected'` for the selected rows, or
     * `undefined` for every row.
     */
    rows?: Array<RowId> | 'selected';

    /**
     * The number of generated series, updated in order.
     */
    seriesCount: number;

    /**
     * The chart type.
     */
    type: ChartingChartType;
}


/* *
 *
 *  Class
 *
 * */

/**
 * Creates Highcharts charts from the Grid data.
 */
class Charting {

    /* *
     *
     *  Static Properties
     *
     * */

    /**
     * The default charting options.
     */
    public static defaultOptions: ChartingOptions = {
        enabled: false,
        live: true,
        types: [
            'line', 'area', 'column', 'stackedColumn', 'bar', 'pie',
            'scatter', 'bubble'
        ]
    };

    /**
     * The Highcharts namespace used to create charts.
     */
    public static H?: AnyRecord;


    /* *
     *
     *  Static Functions
     *
     * */

    /**
     * Registers the Highcharts namespace used to create charts. Called
     * automatically when Highcharts is loaded before the Grid.
     *
     * @param H
     * The Highcharts namespace.
     */
    public static useHighcharts(H: AnyRecord): void {
        if (H && !Charting.H) {
            Charting.H = H;
        }
    }


    /* *
     *
     *  Properties
     *
     * */

    /**
     * The Grid the charts are created from.
     */
    public readonly grid: Grid;

    /**
     * The popup showing the last chart created without `renderTo`.
     */
    public popup?: ChartPopup;

    /**
     * Callbacks detaching the context menus of the column headers, by header
     * cell.
     *
     * @internal
     */
    public headerMenus: Map<HeaderCell, () => void> = new Map();

    /**
     * The charts that follow the Grid data.
     */
    private liveCharts: Array<LiveChart> = [];

    /**
     * The timer of a scheduled live chart update.
     */
    private updateTimer?: number;


    /* *
     *
     *  Constructor
     *
     * */

    /**
     * Constructs the charting controller of a Grid.
     *
     * @param grid
     * The Grid the charts are created from.
     */
    constructor(grid: Grid) {
        this.grid = grid;
    }


    /* *
     *
     *  Methods
     *
     * */

    /**
     * Returns the chart types that fit the columns, best match first, limited
     * to the types in `charting.types`.
     *
     * @param columnIds
     * The ids of the columns to chart. Defaults to every enabled column bound
     * to data.
     *
     * @param rows
     * The ids of the rows to chart, or `'selected'` for the selected rows.
     * Defaults to every row after sorting and filtering.
     *
     * @return
     * The recommended chart types.
     */
    public getRecommendations(
        columnIds?: Array<string>,
        rows?: Array<RowId> | 'selected'
    ): Array<ChartingChartType> {
        return this.recommend(
            this.getChartColumns(columnIds, this.resolveRows(rows))
        );
    }

    /**
     * Creates a chart from the Grid data, as it is presented after sorting
     * and filtering.
     *
     * @param options
     * What to chart, how and where.
     *
     * @return
     * The created chart, or `undefined` when no chart was created.
     */
    public createChart(
        options: CreateChartOptions = {}
    ): AnyRecord | undefined {
        const H = Charting.H;
        const grid = this.grid;

        if (!H) {
            warn(
                'Highcharts is not loaded. Load Highcharts ' +
                'before the Grid, or call ' +
                '`Grid.Charting.useHighcharts(Highcharts)`.'
            );
            return;
        }

        const columns = this.getChartColumns(
            options.columns,
            this.resolveRows(options.rows)
        );
        const type = options.type ?? this.recommend(columns)[0];
        const generated = type && buildChartOptions(columns, type);

        if (!type || !generated) {
            warn(
                'The columns hold no numbers to chart.'
            );
            return;
        }

        const columnIds = columns.map((column): string => column.id);
        const beforeEvent = {
            chartOptions: merge(
                generated,
                grid.options?.charting?.chartOptions,
                options.chartOptions
            ),
            columns: columnIds,
            chartType: type
        } as unknown as BeforeChartCreateEvent;

        fireEvent(grid, 'beforeChartCreate', beforeEvent);

        if ((beforeEvent as { defaultPrevented?: boolean }).defaultPrevented) {
            return;
        }

        const live = options.live ?? grid.options?.charting?.live ??
            Charting.defaultOptions.live;

        const create = (container: string | HTMLElement): AnyRecord => {
            const chart: AnyRecord = H.chart(
                container,
                beforeEvent.chartOptions
            );

            if (live) {
                this.liveCharts.push({
                    chart,
                    columns: columnIds,
                    rows: options.rows === 'selected' ?
                        options.rows :
                        options.rows?.slice(),
                    seriesCount: generated.series.length,
                    type
                });
            }

            fireEvent(grid, 'afterChartCreate', {
                chart,
                columns: columnIds,
                chartType: type
            });

            return chart;
        };

        if (options.renderTo) {
            return create(options.renderTo);
        }

        this.popup?.hide();
        this.popup = new ChartPopup(grid, create);
        // Anchored to the Grid, so that the popup follows it on reflow.
        this.popup.show(grid.contentWrapper);

        return this.popup.chart;
    }

    /**
     * Updates the live charts with the Grid data, as it is presented after
     * sorting and filtering. Charts that were destroyed stop following the
     * Grid.
     *
     * A chart is left as it is when its columns no longer give the same
     * series, for example when one of them was removed from the Grid.
     */
    public updateLiveCharts(): void {
        clearTimeout(this.updateTimer);
        delete this.updateTimer;

        // A destroyed chart has its properties deleted.
        this.liveCharts = this.liveCharts.filter(
            (live): boolean => !!live.chart.options
        );

        for (const live of this.liveCharts) {
            const { chart } = live;
            const columns = this.getChartColumns(
                live.columns,
                this.resolveRows(live.rows)
            );
            const generated = columns.length === live.columns.length ?
                buildChartOptions(columns, live.type) :
                void 0;
            const series: Array<AnyRecord> = generated?.series || [];

            if (series.length !== live.seriesCount) {
                continue;
            }

            const categories = generated?.xAxis?.categories;
            if (categories) {
                chart.xAxis[0]?.setCategories(categories, false);
            }

            series.forEach((options, i): void => {
                chart.series[i]?.setData(options.data, false);
            });

            chart.redraw();
        }
    }

    /**
     * Updates the live charts that follow the row selection.
     *
     * @internal
     */
    public onRowSelectionChange(): void {
        if (this.liveCharts.some((live): boolean => live.rows === 'selected')) {
            this.updateLiveCharts();
        }
    }

    /**
     * Updates the live charts once the current task is done, so that several
     * changes in a row update them once.
     *
     * @internal
     */
    public scheduleLiveChartsUpdate(): void {
        if (this.liveCharts.length && this.updateTimer === void 0) {
            this.updateTimer = setTimeout(
                (): void => this.updateLiveCharts()
            ) as unknown as number;
        }
    }

    /**
     * Detaches the context menus of the column headers.
     *
     * @internal
     */
    public detachHeaderMenus(): void {
        this.headerMenus.forEach((detach): void => detach());
        this.headerMenus.clear();
    }

    /**
     * Destroys the charting controller and the chart popup.
     */
    public destroy(): void {
        clearTimeout(this.updateTimer);
        delete this.updateTimer;
        this.liveCharts.length = 0;
        this.detachHeaderMenus();
        this.popup?.hide();
        delete this.popup;
    }

    /**
     * Returns the chart types that fit the columns, limited to the types in
     * `charting.types` and, once Highcharts is loaded, to the types its loaded
     * modules can draw, such as `bubble`, which needs `highcharts-more.js`.
     *
     * @param columns
     * The columns prepared for charting.
     *
     * @return
     * The recommended chart types.
     */
    private recommend(columns: Array<ChartColumn>): Array<ChartingChartType> {
        const allowed = this.grid.options?.charting?.types ??
            Charting.defaultOptions.types ?? [];

        const seriesTypes = Charting.H?.seriesTypes;

        return recommend(columns).filter((type): boolean => (
            allowed.includes(type) &&
            (!seriesTypes || !!seriesTypes[getSeriesType(type)])
        ));
    }

    /**
     * Resolves the rows to chart to their ids.
     *
     * @param rows
     * The ids of the rows, `'selected'` for the selected rows, or `undefined`
     * for every row.
     *
     * @return
     * The ids of the rows, or `undefined` for every row.
     */
    private resolveRows(
        rows?: Array<RowId> | 'selected'
    ): Array<RowId> | undefined {
        if (rows !== 'selected') {
            return rows;
        }

        const selected = this.grid.rowSelection?.getSelectedRowIds();
        return selected?.length ? selected : void 0;
    }

    /**
     * Collects the values of the columns as the Grid presents them, after
     * sorting and filtering.
     *
     * @param columnIds
     * The ids of the columns. Defaults to every enabled column bound to data.
     *
     * @param rowIds
     * The ids of the rows. Defaults to every row after sorting and filtering.
     *
     * @return
     * The columns prepared for charting.
     */
    private getChartColumns(
        columnIds?: Array<string>,
        rowIds?: Array<RowId>
    ): Array<ChartColumn> {
        const { grid } = this;
        const { columnPolicy, dataProvider, viewport } = grid;
        const dataTable = dataProvider instanceof LocalDataProvider ?
            dataProvider.getDataTable(true) :
            void 0;
        const result: Array<ChartColumn> = [];

        if (!dataTable || !(dataProvider instanceof LocalDataProvider)) {
            warn(
                'Charts can only be created from a local ' +
                'data provider.'
            );
            return result;
        }

        const rowIndexes = rowIds && getRowIndexes(
            dataTable,
            rowIds,
            dataProvider.options.idColumn
        );

        for (const columnId of columnIds ?? grid.enabledColumns ?? []) {
            const sourceId = columnPolicy.getColumnSourceId(columnId);
            const values = sourceId && dataTable.getColumn(sourceId);
            const column = viewport?.getColumn(columnId);

            if (!values || !column) {
                continue;
            }

            result.push({
                id: columnId,
                name: getColumnName(column),
                dataType: column.dataType,
                format: column.options.cells?.format,
                values: rowIndexes ?
                    rowIndexes.map((i): DataTableCellType => values[i]) :
                    Array.from(values)
            });
        }

        return result;
    }
}


/* *
 *
 *  Default Export
 *
 * */

export default Charting;
