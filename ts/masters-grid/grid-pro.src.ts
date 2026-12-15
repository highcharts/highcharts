// SPDX-License-Identifier: LicenseRef-Highcharts
/**
 * @license Highcharts Grid Pro v@product.version@ (@product.date@)
 * @module grid/grid-pro
 *
 * (c) 2009-2026 Highsoft AS
 *
 * Commercial use of this software is governed by
 * the Highsoft Standard License Agreement, see www.highcharts.com/license.
 * Non-commercial use is governed by the Highsoft EULA,
 * see www.highcharts.com/license-eula
 */


/* *
 *
 *  Imports
 *
 * */

import type _Options from '../Grid/Core/Options';

import AST from '../Core/Renderer/HTML/AST.js';
import Templating from '../Core/Templating.js';
import ColumnResizing from '../Grid/Core/Table/ColumnResizing/ColumnResizing.js';
import DataConnector from '../Data/Connectors/DataConnector.js';
import DataConverter from '../Data/Converters/DataConverter.js';
import DataCursor from '../Data/DataCursor.js';
import _Grid from '../Grid/Core/Grid.js';
import DataModifier from '../Data/Modifiers/DataModifier.js';
import DataPool from '../Data/DataPool.js';
import DataTable from '../Data/DataTable.js';
import Defaults from '../Grid/Core/Defaults.js';
import Globals from '../Grid/Core/Globals.js';
import {
    isHighContrastModeActive
} from '../Accessibility/HighContrastMode.js';
import { merge } from '../Shared/Utilities.js';

import Table from '../Grid/Core/Table/Table.js';
import Column from '../Grid/Core/Table/Column.js';
import HeaderCell from '../Grid/Core/Table/Header/HeaderCell.js';
import TableRow from '../Grid/Core/Table/Body/TableRow.js';
import TableCell from '../Grid/Core/Table/Body/TableCell.js';
import CellContextMenuBuiltInActions
    from '../Grid/Core/ContextMenu/ContextMenuCompat.js';
import ContextMenu
    from '../Grid/Core/ContextMenu/ContextMenuRegistry.js';
import SvgIcons from '../Grid/Core/UI/SvgIcons.js';

import ResponsiveComposition from '../Grid/Core/Responsive/ResponsiveComposition.js';

import AdvancedFilteringComposition from '../Grid/Pro/AdvancedFiltering/AdvancedFilteringComposition.js';
import GridEvents from '../Grid/Pro/GridEvents.js';
import CellEditingComposition from '../Grid/Pro/CellEditing/CellEditingComposition.js';
import CellSelectionComposition from '../Grid/Pro/CellSelection/CellSelectionComposition.js';
import CreditsProComposition from '../Grid/Pro/Credits/CreditsProComposition.js';
import Charting from '../Grid/Pro/Charting/Charting.js';
import ChartingComposition from '../Grid/Pro/Charting/ChartingComposition.js';
import ExportingComposition from '../Grid/Pro/Export/ExportingComposition.js';
import ValidatorComposition from '../Grid/Pro/ColumnTypes/ValidatorComposition.js';
import CellRenderersComposition from '../Grid/Pro/CellRendering/CellRenderersComposition.js';
import CellRendererRegistry from '../Grid/Pro/CellRendering/CellRendererRegistry.js';
import PaginationComposition from '../Grid/Pro/Pagination/PaginationComposition.js';
import LicenseValidationComposition from '../Grid/Pro/License/LicenseValidationComposition.js';
import RowPinningComposition from '../Grid/Pro/RowPinning/RowPinningComposition.js';
import RowSelectionComposition from '../Grid/Pro/RowSelection/RowSelectionComposition.js';
import SearchComposition from '../Grid/Pro/Search/SearchComposition.js';
import TableEditingComposition from '../Grid/Pro/TableEditing/TableEditingComposition.js';
import TreeViewComposition from '../Grid/Pro/TreeView/TreeViewComposition.js';
import SummaryRowsComposition from '../Grid/Pro/SummaryRows/SummaryRowsComposition.js';
import SummaryColumnsComposition from '../Grid/Pro/SummaryColumns/SummaryColumnsComposition.js';
import Pagination from '../Grid/Core/Pagination/Pagination.js';
import CellContentPro from '../Grid/Pro/CellRendering/CellContentPro.js';
import CellRenderer from '../Grid/Pro/CellRendering/CellRenderer.js';

import Popup from '../Grid/Core/UI/Popup.js';

import DataProviderRegistry from '../Grid/Core/Data/DataProviderRegistry.js';

/* *
 *
 *  Registers Imports
 *
 * */

// Connectors
import '../Data/Connectors/CSVConnector.js';
import '../Data/Connectors/GoogleSheetsConnector.js';
import '../Data/Connectors/HTMLTableConnector.js';
import '../Data/Connectors/JSONConnector.js';
import '../Data/Modifiers/ChainModifier.js';
import '../Data/Modifiers/InvertModifier.js';
import '../Data/Modifiers/RangeModifier.js';
import '../Data/Modifiers/SortModifier.js';
import '../Data/Modifiers/FilterModifier.js';

// Compositions
import '../Grid/Core/Responsive/ResponsiveComposition.js';
import '../Grid/Pro/AdvancedFiltering/AdvancedFilteringComposition.js';
import '../Grid/Pro/RowPinning/RowPinningComposition.js';
import '../Grid/Pro/RowSelection/RowSelectionComposition.js';
import '../Grid/Pro/Search/SearchComposition.js';
import '../Grid/Pro/GridEvents.js';
import '../Grid/Pro/CellEditing/CellEditingComposition.js';
import '../Grid/Pro/CellSelection/CellSelectionComposition.js';
import '../Grid/Pro/ColumnTypes/ValidatorComposition.js';
import '../Grid/Pro/Credits/CreditsProComposition.js';
import '../Grid/Pro/Export/ExportingComposition.js';
import '../Grid/Pro/License/LicenseValidationComposition.js';
import '../Grid/Pro/Pagination/PaginationComposition.js';
import '../Grid/Pro/SummaryColumns/SummaryColumnsComposition.js';
import '../Grid/Pro/SummaryRows/SummaryRowsComposition.js';
import '../Grid/Pro/TableEditing/TableEditingComposition.js';
import '../Grid/Pro/TreeView/TreeViewComposition.js';
import '../Grid/Pro/TreeView/TreeViewValidation.js';

// Cell Renderers
import '../Grid/Pro/CellRendering/CellRenderer.js';
import '../Grid/Pro/CellRendering/CellContentPro.js';
import '../Grid/Pro/CellRendering/CellRenderersComposition.js';
import '../Grid/Pro/CellRendering/Renderers/TextRenderer.js';
import '../Grid/Pro/CellRendering/Renderers/CheckboxRenderer.js';
import '../Grid/Pro/CellRendering/Renderers/SelectRenderer.js';
import '../Grid/Pro/CellRendering/Renderers/TextInputRenderer.js';
import '../Grid/Pro/CellRendering/Renderers/DateInputRenderer.js';
import '../Grid/Pro/CellRendering/Renderers/DateTimeInputRenderer.js';
import '../Grid/Pro/CellRendering/Renderers/TimeInputRenderer.js';
import '../Grid/Pro/CellRendering/Renderers/SparklineRenderer.js';
import '../Grid/Pro/CellRendering/Renderers/NumberInputRenderer.js';

import '../Grid/Core/Data/LocalDataProvider.js';
import '../Grid/Pro/Data/RemoteDataProvider.js';


/* *
 *
 *  Namespace
 *
 * */

const G = {
    AST,
    CellContextMenuBuiltInActions,
    ContextMenu,
    CellContentPro,
    CellRenderer,
    CellRendererRegistry,
    Charting,
    classNamePrefix: Globals.classNamePrefix,
    Column,
    ColumnResizing,
    DataConnector,
    DataConverter,
    DataCursor,
    DataModifier,
    DataPool,
    DataProviderRegistry,
    DataTable,
    defaultOptions: Defaults.defaultOptions,
    Grid: _Grid,
    grid: _Grid.grid,
    grids: _Grid.grids,
    HeaderCell,
    isHighContrastModeActive,
    merge: merge,
    Pagination,
    Popup,
    product: 'Grid Pro',
    setOptions: Defaults.setOptions,
    SvgIcons,
    Table,
    TableCell,
    TableRow,
    Templating,
    version: Globals.version,
    win: Globals.win
} as const;

GridEvents.compose(G.Grid, G.Column, G.HeaderCell, G.TableCell);
AdvancedFilteringComposition.compose(G.Grid);
SearchComposition.compose(G.Grid);
CellEditingComposition.compose(G.Table, G.TableCell, G.Column);
CreditsProComposition.compose(G.Grid);
ExportingComposition.compose(G.Grid);
ChartingComposition.compose(G.Grid, G.Table, G.TableCell);
ValidatorComposition.compose(G.Table);
CellRenderersComposition.compose(G.Column);
PaginationComposition.compose(G.Pagination);
LicenseValidationComposition.compose(G.Grid);
RowPinningComposition.compose(
    G.Grid, G.Table, G.Column,
    G.TableRow, G.TableCell
);
RowSelectionComposition.compose(G.Grid, G.Table, G.TableCell);
CellSelectionComposition.compose(
    G.Grid, G.Table, G.TableCell, G.HeaderCell
);
TableEditingComposition.compose(G.Grid);
TreeViewComposition.compose(G.Grid, G.Table, G.TableCell, G.HeaderCell);
SummaryRowsComposition.compose(G.Grid, G.Table, G.TableCell);
SummaryColumnsComposition.compose(G.Grid, G.Column, G.TableCell);
ResponsiveComposition.compose(G.Grid);


/* *
 *
 * Named Exports
 *
 * */

export {
    AST,
    CellContextMenuBuiltInActions,
    ContextMenu,
    CellContentPro,
    CellRenderer,
    CellRendererRegistry,
    Charting,
    Column,
    ColumnResizing,
    DataConnector,
    DataConverter,
    DataCursor,
    DataModifier,
    DataProviderRegistry,
    DataPool,
    DataTable,
    _Grid as Grid,
    HeaderCell,
    isHighContrastModeActive,
    _Options as Options,
    Pagination,
    Popup,
    SvgIcons,
    Table,
    TableCell,
    Templating
};

export const {
    classNamePrefix,
    defaultOptions,
    grid,
    grids,
    product,
    setOptions,
    version,
    win
} = G;


/* *
 *
 *  Classic Extensions
 *
 * */

const wnd = G.win as { Highcharts?: unknown };
if (wnd.Highcharts) {
    G.CellRendererRegistry.types.sparkline.useHighcharts(wnd.Highcharts);
    G.Charting.useHighcharts(wnd.Highcharts);
}


/* *
 *
 *  Default Export
 *
 * */

namespace G {
    export type Options = _Options;
}

export default G;
