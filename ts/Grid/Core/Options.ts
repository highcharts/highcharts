/* *
 *
 *  Grid options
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
 *
 * */

/* *
 *
 *  Imports
 *
 * */

import type {
    A11yOptions,
    HeaderCellA11yOptions,
    LangAccessibilityOptions
} from './Accessibility/A11yOptions';
import type {
    PaginationLangOptions,
    PaginationOptions
} from './Pagination/PaginationOptions';
import type { ColumnResizingMode } from './Table/ColumnResizing/ColumnResizing';
import type { ColumnDataType } from './Table/Column';
import type { DataProviderOptionsType } from './Data/DataProviderType';
import type DataTable from '../../Data/DataTable';
import type { CellType as DataTableCellType } from '../../Data/DataTable';
import type { DataTableOptionsObject } from '../../Data/DataTableOptions';
import type Cell from './Table/Cell';
import type Column from './Table/Column';
import type TableCell from './Table/Body/TableCell';
import type {
    CellMenuTarget,
    TableMenuTarget
} from './ContextMenu/ContextMenuTarget';
import type { ContextMenuOptions } from './ContextMenu/ContextMenuOptions';
import type { IconRegistryValue } from './UI/SvgIcons';
import type { LangOptionsCore } from '../../Shared/LangOptionsCore';
import type {
    Condition as ColumnFilteringCondition
} from './Table/Actions/ColumnFiltering/FilteringTypes';
import type CSSObject from '../../Core/Renderer/CSSObject';


/* *
 *
 *  Declarations
 *
 * */

/**
 * Callback function to be called when a header event is triggered. Returns a
 * formatted cell's string.
 */
export type CellFormatterCallback = (this: Cell) => string;

/**
 * Callback function to resolve the value of an unbound column cell.
 * For bound columns, overrides only the rendered content - sorting,
 * filtering, and export remain unaffected.
 */
export type CellValueGetterCallback = (
    this: TableCell,
    cell: TableCell
) => (DataTableCellType | Promise<DataTableCellType>);

/**
 * Callback function to be called when a header event is triggered. Returns a
 * formatted header's string.
 */
export type HeaderFormatterCallback = (this: Column) => string;

/**
 * Callback function to resolve dynamic style for a grid entity.
 */
export type StyleCallback<T> = (this: T, target: T) => CSSObject;

/**
 * A static style object or a callback that returns one.
 */
export type StyleValue<T> = CSSObject | StyleCallback<T>;

/**
 * Column sorting order type.
 */
export type ColumnSortingOrder = 'asc' | 'desc' | null;

/**
 * Options to control the content and the user experience of a grid structure.
 */
export interface Options {

    /**
     * Accessibility options for the grid.
     */
    accessibility?: A11yOptions;

    /**
     * Pagination options for the grid.
     *
     * @sample grid-lite/basic/pagination-alignment-controls
     *         Pagination
     */
    pagination?: PaginationOptions;

    /**
     * Options for the table caption.
     */
    caption?: CaptionOptions;

    /**
     * Default options for all the columns in the grid. Can be overridden
     * by the `dataTypeColumnDefaults` and individual column options.
     */
    columnDefaults?: ColumnOptions;

    /**
     * Options for individual columns.
     */
    columns?: Array<IndividualColumnOptions>;

    /**
     * Options for the data provider.
     *
     * @sample grid-lite/basic/data-connector
     *         Data from connector
     * @sample grid-lite/options/data-table-instance
     *         Data from a DataTable instance
     * @sample grid-lite/options/data-columns
     *         Data from column arrays
     * @sample grid-pro/demo/serverside-data
     *         Server-side data
     */
    data?: DataProviderOptionsType;

    /**
     * Data table with the data to display in the grid structure. Deprecated,
     * use {@link https://api.highcharts.com/grid/data.local.dataTable | `data.dataTable`}
     * instead.
     *
     * @deprecated 2.3.0
     * @deprnote Use `data.dataTable` instead.
     */
    dataTable?: DataTable | DataTableOptionsObject;

    /**
     * Options for the description of the grid.
     */
    description?: DescriptionOptions;

    /**
     * Defines the structure of levels in header. Used for grouping columns
     * headers.
     *
     * An array where each item can be either a string (column ID) or an object
     * of type {@link https://api.highcharts.com/grid/typedoc/interfaces/Grid_Core_Options.GroupedHeaderOptions.html | GroupedHeaderOptions}.
     *
     * @sample grid-lite/basic/grouped-headers Grouped headers
     */
    header?: Array<GroupedHeaderOptions | string>;

    /**
     * The unique id of the grid. It is generated automatically, if not set.
     */
    id?: string;

    /**
     * Language options for the grid.
     *
     * @sample grid-lite/demo/internationalization Internationalization
     */
    lang?: LangOptions;

    /**
     * Time options for the grid.
     */
    time?: TimeOptions;

    /**
     * Options to control the way grid is rendered.
     */
    rendering?: RenderingSettings;
}

/**
 * Options to control the way grid is rendered.
 */
export interface RenderingSettings {
    /**
     * Custom or override icons for the grid. Keys are icon names (either
     * built-in names from the default registry or custom names). Values
     * are either an SVG definition object or a raw SVG markup string.
     * Built-in icons can be overridden; new names can be used for custom
     * icons and referenced where an icon name is accepted (e.g. menu
     * items, pagination buttons).
     *
     * @example
     * ```js
     * rendering: {
     *   icons: {
     *     chevronRight: '<svg>...</svg>',
     *     myCustomIcon: { width: 16, height: 16, children: [{ d: '...' }] }
     *   }
     * }
     * ```
     *
     * @sample grid-lite/basic/custom-icons Custom icons
     */
    icons?: Record<string, IconRegistryValue>;

    /**
     * Options to control the columns rendering.
     */
    columns?: ColumnsSettings;

    /**
     * Options to control the rows rendering.
     */
    rows?: RowsSettings;

    /**
     * Options to control the header rendering.
     */
    header?: HeaderSettings;

    /**
     * Options to control how popups are rendered.
     */
    popups?: PopupsSettings;

    /**
     * Options to control the table rendering.
     */
    table?: TableSettings;

    /**
     * Theme class name(s) on the grid container.
     * A non-empty value also adds `.hcg-themed`, which applies table surface
     * styles. An empty string disables theming.
     *
     * @default 'hcg-theme-default'
     */
    theme?: string;
}

/**
 * Options to control the columns rendering.
 */
export interface ColumnsSettings {
    /**
     * Buffer of columns to render outside the visible area from the left and
     * from the right while scrolling. The bigger the buffer, the less flicker
     * will be seen while scrolling, but the more columns will have to be
     * rendered.
     *
     * Cannot be lower than 0.
     *
     * @default 2
     */
    bufferSize?: number;

    /**
     * Options for the columns resizing.
     */
    resizing?: ResizingOptions;

    /**
     * Whether all columns should use one fixed width, resolved from
     * `columnDefaults.width` or a fallback width. When enabled, the grid skips
     * per-column width and offset calculations, column resizing mode
     * initialization and column resize handles.
     *
     * Enabling this option can improve initialization performance for very wide
     * grids, especially together with column virtualization.
     *
     * @sample grid-lite/options/columns-virtualization
     *         Column virtualization
     *
     * @default false
     */
    strictWidths?: boolean;

    /**
     * Columns virtualization option renders columns that are visible in the
     * viewport only. In case of wide data sets, the enabled option improves
     * performance and saves memory.
     *
     * The option is automatically set to `true` when the number of columns
     * reaches the `virtualizationThreshold` option value. If defined, it takes
     * precedence over the `virtualizationThreshold` option.
     *
     * @sample grid-lite/options/columns-virtualization
     *         Column virtualization
     *
     * @default undefined
     */
    virtualization?: boolean;

    /**
     * The columns virtualization threshold option sets the column count limit
     * at which virtualization is activated. When the number of columns reaches
     * this threshold, virtualization is enabled to optimize performance.
     *
     * The option has no effect when the `virtualization` option is defined.
     *
     * @default 20
     */
    virtualizationThreshold?: number;
}

/**
 * Options to control the columns resizing.
 */
export interface ResizingOptions {
    /**
     * Whether the columns resizing is enabled. If `true`, the user can
     * resize the columns by dragging the column header edges.
     *
     * @sample grid-lite/basic/column-resizing-disabled Column resizing disabled
     *
     * @default true
     */
    enabled?: boolean;

    /**
     * Determines how column widths are adjusted when resizing.
     * - `'adjacent'`: Resizing a column will also adjust the width of its
     *   immediate neighbor, keeping the rest of the columns in the same place.
     *   This is the default mode.
     * - `'independent'`: Only the resized column is changed; all columns to
     *   its right retain their current pixel widths, effectively "freezing"
     *   their widths.
     * - `'distributed'`: Only the resized column is affected; other column
     *   width settings will not be changed.
     *
     * @sample grid-lite/basic/column-resizing Column resizing
     * @sample grid-lite/basic/custom-column-resizing-mode
     *         Custom resizing mode
     *
     * @default 'adjacent'
     */
    mode?: ColumnResizingMode;
}

/**
 * Options to control the rows rendering.
 */
export interface RowsSettings {
    /**
     * Buffer of rows to render outside the visible area from the top and from
     * the bottom while scrolling. The bigger the buffer, the less flicker will
     * be seen while scrolling, but the more rows will have to be rendered.
     *
     * Cannot be lower than 0.
     *
     * @default 10
     */
    bufferSize?: number;

    /**
     * Defines the minimum height of the table body (`tbody`) based on the
     * number of rows that should be visible in the viewport.
     *
     * If set to `null`, the minimum height will not be enforced.
     *
     * It's ignored when height of the container is set or the `min-height`
     * style is set on the `tbody` by the user.
     *
     * @default 2
     */
    minVisibleRows?: number | null;

    /**
     * Whether the height of the rows should be calculated automatically based
     * on the content of the cells. If `true`, the ellipsis will be used to
     * indicate that the content is too long to fit in the cell.
     *
     * When there is no need to have different row heights, it is recommended
     * to set this option to `true` for the performance reasons, to avoid the
     * unnecessary calculations.
     *
     * @sample grid-lite/basic/strict-row-heights Strict row heights
     *
     * @default false
     */
    strictHeights?: boolean;

    /**
     * Rows virtualization option render rows that are visible in the viewport
     * only. In case of large data set, the enabled option improve performance
     * and saves memory.
     *
     * The option is automatically set to `true` when the number of rows reaches
     * the `virtualizationThreshold` option value. If defined, it takes the
     * precedence over the `virtualizationThreshold` option.
     *
     * @sample grid-lite/options/rows-virtualization
     *         Row virtualization
     *
     * @default false
     */
    virtualization?: boolean;

    /**
     * The rows virtualization threshold option sets the row count limit at
     * which virtualization is activated. When the number of rows reaches this
     * threshold, virtualization is enabled to optimize performance.
     *
     * The option has no effect when the `virtualization` option is defined.
     *
     * @default 50
     */
    virtualizationThreshold?: number;

    /**
     * Additional CSS class names applied to every body row (`<tr>`).
     */
    className?: string;

    /**
     * Additional CSS class names applied to even body rows (`<tr>`), matching
     * the `.hcg-row-even` parity used by the grid.
     */
    evenClassName?: string;

}

/**
 * Options to control the header rendering.
 */
export interface HeaderSettings {
    /**
     * Whether the header should be rendered.
     *
     * @default true
     */
    enabled?: boolean;
}

/**
 * Options to control the table rendering.
 */
export interface PopupsSettings {

    /**
     * Whether popups, such as context menus and the column filter, are laid
     * out inside the Grid container, which hides its overflow and so cuts
     * them off at its edges.
     *
     * Defaults to whether the browser lacks the Popover API: where popovers
     * are available, popups are laid out against the window instead, where
     * nothing clips them, and close when their anchor scrolls off screen.
     *
     * @internal
     */
    insideContainer?: boolean;
}

export interface TableSettings {
    /**
     * The custom CSS class name for the table.
     */
    className?: string;

    /**
     * Options for the context menu of the table body, which opens next to the
     * cells rather than on one, and so on the whole of the body while the
     * table holds no row.
     *
     * @sample grid-pro/options/table-editing-empty Adding the first row
     */
    contextMenu?: ContextMenuOptions<TableMenuTarget>;
}

/**
 * Column options that can be shared between columns but can be set for each
 * column individually.
 */
export interface ColumnOptions {

    /**
     * Options for all cells in the column.
     */
    cells?: ColumnCellOptions;

    /**
     * The data type of the column. Can be one of `string`, `number`,
     * `boolean` or `date`.
     *
     * If not set, the data type is inferred from the first cell in the
     * column.
     */
    dataType?: ColumnDataType;

    /**
     * Options for all the header cells in the column.
     */
    header?: ColumnHeaderOptions;

    /**
     * Column sorting options.
     *
     * @sample grid-pro/basic/sorting-options Sorting options
     */
    sorting?: ColumnSortingOptions;

    /**
     * The width of the column. It can be set in pixels, as a percentage of the
     * table width, or `'auto'`. If unset or `'auto'`, the remaining table
     * width is distributed between columns without an explicit width.
     *
     * The final width is also constrained by `minWidth` and `maxWidth`, if
     * they are set.
     */
    width?: number | string;

    /**
     * The minimum width of the column. It can be set in pixels or as a
     * percentage of the table width.
     *
     * @sample grid-lite/options/column-width-limits Column width limits
     */
    minWidth?: number | string;

    /**
     * The maximum width of the column. It can be set in pixels or as a
     * percentage of the table width.
     *
     * @sample grid-lite/options/column-width-limits Column width limits
     */
    maxWidth?: number | string;

    /**
     * Filtering options for the column.
     *
     * @sample grid-lite/basic/column-filtering Column filtering
     */
    filtering?: ColumnFilteringOptions;

    /**
     * CSS styles for the whole column, applied to the header and body cells.
     * Can be a static style object or a callback that returns one.
     */
    style?: StyleValue<Column>;

    /**
     * Whether the column should be included in exports.
     *
     * For unbound columns, exporting is always disabled.
     *
     * @default true
     */
    exportable?: boolean;
}

/**
 * Options for all cells in the column.
 */
export interface ColumnCellOptions {

    /**
     * Whether cells in this column should be rendered as row header cells.
     *
     * When enabled, body cells are rendered as `<th scope="row">` instead of
     * `<td>`. This is useful for accessible data grids where the first column
     * acts as a row header.
     *
     * @default false
     */
    rowHeader?: boolean;

    /**
     * Allows to define an additional class name to all table cells in the
     * column. Applied only to cell that are in the table, not in the column
     * header. It is updated with every cell's value change.
     *
     * It uses templating, where context is the table cell instance.
     *
     * @default undefined
     */
    className?: string;

    /**
     * The format of the cell content within the given column of the grid.
     * Applied only to cell that are in the table, not in the column header.
     *
     * When not set, the default format `'{value}'` is used.
     *
     * @sample grid-pro/basic/cell-formatting Cell formatting
     *
     * @default undefined
     */
    format?: string;

    /**
     * Callback function for formatting cells within the given column of the
     * grid. Applied only to cell that are in the table not the column
     * header.
     *
     * @sample grid-pro/basic/cell-formatting Cell formatting
     *
     * @return
     * A string to be set as a table cell's content.
     */
    formatter?: CellFormatterCallback;

    /**
     * Callback function to resolve the value of an unbound column cell.
     * For bound columns, overrides only the rendered content - sorting,
     * filtering, and export remain unaffected.
     *
     * Use it with `dataId: null` to derive the value from the other columns of
     * the same row. Such a column is unbound, so it is never editable, and it
     * is re-resolved whenever a cell of its row is edited. For plain
     * aggregation, prefer the declarative `columnAggregator` option, which this
     * callback overrides when both are set.
     */
    valueGetter?: CellValueGetterCallback;

    /**
     * Context menu options for table body cells. When configured, a custom
     * context menu will be shown on right-click.
     *
     * @sample grid-lite/demo/cell-context-menu Cell context menu
     * @sample grid-pro/basic/cell-context-menu Cell context menu with built-ins
     */
    contextMenu?: ContextMenuOptions<CellMenuTarget>;

    /**
     * CSS styles for table body cells in the column.
     * Can be a static style object or a callback that returns one.
     */
    style?: StyleValue<Cell>;
}

/**
 * Options for the header cells in the columns.
 */
export interface ColumnHeaderOptions {

    /**
     * Allows user to define an additional class name only to the column header.
     *
     * It uses templating, where context is the header cell instance.
     *
     * @default undefined
     */
    className?: string;

    /**
     * The format of the column header. Use `{id}` to display the column id.
     */
    format?: string;

    /**
     * Callback function for formatting the column header. It is called for each
     * column header cell.
     *
     * @return
     * A string to be set as a header cell's content.
     */
    formatter?: HeaderFormatterCallback;

    /**
     * CSS styles for the column header cells.
     * Can be a static style object or a callback that returns one.
     */
    style?: StyleValue<Column>;
}

/**
 * Column sorting options available for applying to all columns at once.
 */
export interface ColumnSortingOptions {
    /**
     * Whether to allow users to sort values in column. When it is enabled,
     * the column header will be clickable.
     *
     * When sorting is disabled (`false`), this column cannot be sorted by the
     * user interface. However, the order of rows in this column may still
     * change when other columns are sorted.
     *
     * @sample grid-pro/basic/sorting-options Sorting options
     *
     * @default true
     */
    enabled?: boolean;

    /**
     * Sequence of sorting orders used when toggling sorting from the user
     * interface (for example by clicking the column header).
     *
     * The sequence can contain any number of values, in any order, with
     * duplicates allowed. Allowed values are: `'asc'`, `'desc'`, and `null`.
     *
     * If the sequence is empty (`[]`), sorting toggles become a no-op while
     * the sortable UI can still be shown.
     *
     * This option can be set in both `columnDefaults.sorting` and
     * `columns[].sorting`.
     *
     * @default ['asc', 'desc', null]
     */
    orderSequence?: ColumnSortingOrder[];

    /**
     * Custom compare function to sort the column values. It overrides the
     * default sorting behavior. If not set, the default sorting behavior is
     * used.
     *
     * @param a
     * The first value to compare.
     *
     * @param b
     * The second value to compare.
     *
     * @return
     * A number indicating whether the first value (`a`) is less than (`-1`),
     * equal to (`0`), or greater than (`1`) the second value (`b`).
     */
    compare?: (a: DataTableCellType, b: DataTableCellType) => number;
}

/**
 * Column sorting options that can be set for each column individually.
 */
export interface IndividualColumnSortingOptions extends ColumnSortingOptions {
    /**
     * The initial sorting order of the column. Can be either `asc` for
     * ascending, `desc` for descending, or `null` for disabled.
     *
     * @default null
     */
    order?: ColumnSortingOrder;

    /**
     * Priority of this column when multiple columns are sorted. Lower numbers
     * have higher priority.
     */
    priority?: number;
}

/**
 * Column options that can be set for each column individually.
 */
export interface IndividualColumnOptions extends ColumnOptions {
    /**
     * The custom CSS class name for the column. Applied also to cells that are
     * in the table and also to the column header cells.
     *
     * It does not use templating.
     *
     * @sample grid-pro/basic/custom-class Custom class
     *
     * @default undefined
     */
    className?: string;

    /**
     * Whether the column is enabled and should be displayed. If `false`,
     * the column will not be rendered.
     *
     * @sample grid-lite/options/column-enabled
     *         Toggle column visibility
     *
     * @default true
     */
    enabled?: boolean;

    /**
     * The column id used by Grid as the column identity.
     */
    id: string;

    /**
     * The id of the data source column.
     *
     * - `undefined`: defaults to `id`.
     * - `null`: forces the column to be unbound.
     */
    dataId?: string | null;

    /**
     * Column sorting options for this specific column.
     *
     * Use this to override `columnDefaults.sorting` or to define initial
     * sorting state and priority for multi-column sorting.
     *
     * @sample grid-pro/basic/sorting-options Sorting options
     */
    sorting?: IndividualColumnSortingOptions;
}

export interface CaptionOptions {
    /**
     * The custom CSS class name for the table caption.
     */
    className?: string;

    /**
     * The HTML tag to use for the caption. When set, the caption is rendered
     * as that element (e.g. `h1`, `p`, `span`). Must be one of
     * [AST.allowedTags](https://api.highcharts.com/class-reference/Highcharts.AST#allowedTags)
     * (e.g. `div`, `p`, `span`, `h1`–`h6`).
     *
     * @default 'div'
     */
    htmlTag?: string;

    /**
     * The caption of the grid.
     *
     * @sample grid-lite/options/caption-text
     *         Caption text
     */
    text?: string;
}

export interface DescriptionOptions {
    /**
     * The custom CSS class name for the description.
     */
    className?: string;

    /**
     * The description of the grid.
     */
    text?: string;
}

/**
 * Options to control the structure of table header.
 */
export interface GroupedHeaderOptions {

    /**
     * Accessibility options for one of the column header cells.
     */
    accessibility?: HeaderCellA11yOptions;

    /**
     * The format of the column header. Use `{id}` to display the column id.
     */
    format?: string;

    /**
     * The custom CSS class name for the header.
     */
    className?: string;

    /**
     * The id of column with data.
     */
    columnId?: string;

    /**
     * Current level of header in the whole header tree.
     * @internal
     * @private
     */
    level?: number;

    /**
     * Columns that are displayed below the header.
     */
    columns?: GroupedHeaderOptions[];
}

/**
 * Options for the credits label.
 */
export interface CreditsOptions {
    /**
     * Whether to show the credits.
     *
     * @default true
     */
    enabled?: boolean;

    /**
     * The URL that will be opened when the credits label is clicked.
     *
     * @default 'https://www.highcharts.com?credits'
     */
    href?: string;

    /**
     * The text for the credits label.
     *
     * Reference to Highcharts icon, that is enabled in Grid Lite, by default.
     *
     */
    text?: string;

    /**
     * The position of the credits label.
     *
     * @default 'bottom'
     */
    position?: 'bottom' | 'top';
}


/**
 * Language options for the grid.
 */
export interface LangOptions extends LangOptionsCore {

    /**
     * Configure the accessibility strings in the chart.
     */
    accessibility?: LangAccessibilityOptions;

    /**
     * The text to display when the loading indicator is shown.
     *
     * @default 'Loading...'
     */
    loading?: string;

    /**
     * The text to display when there is no data to show.
     *
     * @default 'No data to display'
     */
    noData?: string;

    /**
     * `Filter` translation.
     *
     * @default 'Filter'
     */
    filter?: string;

    /**
     * `Sort ascending` translation.
     *
     * @default 'Sort ascending'
     */
    sortAscending?: string;

    /**
     * `Sort descending` translation.
     *
     * @default 'Sort descending'
     */
    sortDescending?: string;

    /**
     * `Column` translation.
     *
     * @default 'Column'
     */
    column?: string;

    /**
     * `Set filter` translation.
     *
     * @default 'Set filter'
     */
    setFilter?: string;

    /**
     * Placeholder for the filter value input when the operator select is
     * visible.
     *
     * @default 'Value...'
     */
    filterValuePlaceholder?: string;

    /**
     * Language options for column filtering operators.
     */
    columnFilteringOperators?: Partial<
        Record<ColumnFilteringCondition, string>
    >;

    /**
     * Language options for column filtering operator labels on datetime
     * columns. Overrides matching keys from `columnFilteringOperators`.
     */
    columnFilteringDateTimeOperators?: Partial<
        Record<ColumnFilteringCondition, string>
    >;

    /**
     * Language options for column filtering conditions.
     *
     * @deprecated 3.1.0
     * @deprnote Use `columnFilteringOperators` instead.
     */
    columnFilteringConditions?: Partial<
        Record<ColumnFilteringCondition, string>
    >;

    /**
     * Language options for pagination text values.
     */
    pagination?: PaginationLangOptions;

    /**
     * Language options for the value list of the `oneOf` filtering
     * operator.
     */
    valueListFilter?: ValueListFilterLangOptions;

}

/**
 * Language options for the value list of the `oneOf` filtering operator.
 */
export interface ValueListFilterLangOptions {

    /**
     * Label of the button opening the list when no value is excluded.
     *
     * @default 'All'
     */
    all?: string;

    /**
     * Label of the entry matching the empty cells.
     *
     * @default '(Blanks)'
     */
    blanks?: string;

    /**
     * Label of the entry toggling every listed value.
     *
     * @default '(Select All)'
     */
    selectAll?: string;

    /**
     * Label of the button opening the list when some values are excluded.
     * Placeholder: {count}.
     *
     * @default '{count} selected'
     */
    selected?: string;

    /**
     * Label of the radio button filtering out the rows without a checked
     * value, the `oneOf` operator.
     *
     * @default 'Include selected'
     */
    include?: string;

    /**
     * Label of the radio button filtering out the rows with a checked value,
     * the `noneOf` operator.
     *
     * @default 'Exclude selected'
     */
    exclude?: string;

    /**
     * Label of the button switching to the value list, when the column
     * offers other operators too.
     *
     * @default 'By value'
     */
    byValue?: string;

    /**
     * Label of the button switching to the operator select, when the column
     * offers the value list too.
     *
     * @default 'By condition'
     */
    byCondition?: string;
}


/**
 * Options for the time settings.
 */
export interface TimeOptions {
    /**
     * The timezone to use for formatting time and date. The time zone names
     * can be different between browsers, as described in [mdn docs](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/DateTimeFormat#timezone).
     *
     * @default 'UTC'
     */
    timezone?: string;
}

/**
 * A single value a filtering rule compares the column against.
 */
export type FilteringRuleItem = string | number | boolean | null;

/**
 * Value a filtering rule compares the column against: a single value, or the
 * list of selected values for the `oneOf` and `noneOf` operators.
 */
export type FilteringRuleValue = FilteringRuleItem | FilteringRuleItem[];

/**
 * Active filtering rule for a column.
 */
export interface FilteringRule {
    /**
     * The operator to use for filtering the column.
     */
    operator?: ColumnFilteringCondition;

    /**
     * The value that is used with the operator to filter the column. The
     * `oneOf` and `noneOf` operators take an array of the selected values,
     * where `null` stands for the empty cells.
     */
    value?: FilteringRuleValue;
}

/**
 * Applied column filter state used internally when filtering is executed.
 */
export interface FilteringCondition {
    /**
     * The operator applied to the column filter.
     */
    condition?: ColumnFilteringCondition;

    /**
     * The value applied to the column filter.
     */
    value?: FilteringRuleValue;
}

/**
 * Column filtering options.
 */
export interface ColumnFilteringOptions {
    /**
     * The active filtering rule applied to the column.
     *
     * @example
     * ```js
     * columns: [{
     *   id: 'weight',
     *   filtering: {
     *     enabled: true,
     *     rule: {
     *       operator: 'greaterThan',
     *       value: 100
     *     }
     *   }
     * }]
     * ```
     */
    rule?: FilteringRule;

    /**
     * Restricts the list of available filtering operators for the column.
     *
     * If set, the UI will only display the provided operators that are valid
     * for the column's `dataType`. Invalid operators are ignored.
     *
     * Listing `oneOf` adds a list of the column values, each with a checkbox,
     * and radio buttons including (`oneOf`) or excluding (`noneOf`) the
     * checked values. Next to other operators, buttons switch between
     * filtering by value and by condition. See
     * {@link ColumnFilteringOptions.values}.
     *
     * @example
     * ```js
     * columns: [{
     *   id: 'name',
     *   dataType: 'string',
     *   filtering: {
     *     enabled: true,
     *     operators: ['contains', 'beginsWith']
     *   }
     * }]
     * ```
     */
    operators?: Array<ColumnFilteringCondition>;

    /**
     * The values listed by the `oneOf` operator, in their display order.
     *
     * The selected values are stored in `rule.value`. A `null` entry stands
     * for the empty cells. Defaults to the unique values of the column data.
     * With a remote data provider in Grid Pro, the column data is not loaded
     * in full, so the list is empty unless this option is set.
     *
     * @sample grid-lite/options/filtering-value-list
     *         Filtering by a value list
     */
    values?: FilteringRuleItem[];

    /**
     * The condition to use for filtering the column.
     *
     * @deprecated 3.1.0
     * @deprnote Use `rule.operator` instead.
     */
    condition?: ColumnFilteringCondition;

    /**
     * The value that is used with the condition to filter the column.
     *
     * @deprecated 3.1.0
     * @deprnote Use `rule.value` instead.
     */
    value?: FilteringRuleItem;

    /**
     * Restricts the list of available filtering conditions for the column.
     *
     * @deprecated 3.1.0
     * @deprnote Use `operators` instead.
     *
     * @example
     * ```js
     * columns: [{
     *   id: 'name',
     *   dataType: 'string',
     *   filtering: {
     *     enabled: true,
     *     conditions: ['contains', 'beginsWith']
     *   }
     * }]
     * ```
     */
    conditions?: Array<ColumnFilteringCondition>;

    /**
     * Whether the filtering is enabled or not.
     *
     * @sample grid-lite/basic/column-filtering Column filtering
     * @default false
     */
    enabled?: boolean;

    /**
     * Whether the filtering inputs should be rendered inline in the special
     * table header row (`true`), or should be accessed via a popup (`false`).
     *
     * @sample grid-lite/options/inline-filtering
     *         Inline filtering
     *
     * @default false
     */
    inline?: boolean;

    /**
     * Hides the operator select in filtering UI.
     *
     * Uses {@link ColumnFilteringOptions.rule} operator when valid, otherwise
     * the first operator for the column `dataType` or
     * {@link ColumnFilteringOptions.operators}. Not supported for `boolean`
     * columns (no value input).
     *
     * @sample grid-lite/options/inline-filtering-hide-select
     *         Inline filtering with hidden operator select
     *
     * @default true when {@link ColumnFilteringOptions.operators} has a
     *         single entry, otherwise `false`
     */
    hideOperatorSelect?: boolean;
}

/* *
 *
 *  Default Export
 *
 * */

export default Options;
