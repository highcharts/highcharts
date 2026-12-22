# Test Migration Reference

This document provides reference patterns for test migrations and documents the current test counts.

## Current Status

- **Node.js tests**: 336 passing
- **Playwright tests**: 
  - QUnit bridge: 652 passing
  - Native Playwright (highcharts): 78 passing (includes 56 timezone tests across 8 browser timezones)
  - Native Playwright (dashboards): 34 passing, 1 skipped

## Visual capture readiness tests

Harness regressions belong to the `internal` project; see
`tests/internal/visual-boost.spec.ts`.

Use the actual boost canvas fallback with WebGL disabled. Pause the Playwright
clock before creating the chart, start capture, then advance its animation-frame
chunks. Assert that the PNG embedded in the captured SVG contains drawn pixels;
`chart.hasLoaded` alone does not establish that boost drawing has completed.

## Completed Migrations (Node.js)

These tests were migrated from QUnit/Karma to Node.js native `node:test`:

### Data Tests

#### Formula Tests (26 files)
- `Data/Formula/Functions/ABS.test.ts`
- `Data/Formula/Functions/AND.test.ts`
- `Data/Formula/Functions/AVERAGE.test.ts`
- `Data/Formula/Functions/AVERAGEA.test.ts`
- `Data/Formula/Functions/COUNT.test.ts`
- `Data/Formula/Functions/COUNTA.test.ts`
- `Data/Formula/Functions/IF.test.ts`
- `Data/Formula/Functions/ISNA.test.ts`
- `Data/Formula/Functions/MAX.test.ts`
- `Data/Formula/Functions/MEDIAN.test.ts`
- `Data/Formula/Functions/MIN.test.ts`
- `Data/Formula/Functions/MOD.test.ts`
- `Data/Formula/Functions/MODE.test.ts`
- `Data/Formula/Functions/NOT.test.ts`
- `Data/Formula/Functions/OR.test.ts`
- `Data/Formula/Functions/PRODUCT.test.ts`
- `Data/Formula/Functions/SUM.test.ts`
- `Data/Formula/Functions/XOR.test.ts`
- `Data/Formula/Operators/Divide.test.ts`
- `Data/Formula/Operators/Equal.test.ts`
- `Data/Formula/Operators/Higher.test.ts`
- `Data/Formula/Operators/Lower.test.ts`
- `Data/Formula/Operators/Priorities.test.ts`
- `Data/Formula/Parse.test.ts`
- `Data/Formula/Range.test.ts`
- `Data/Formula/Reference.test.ts`

#### Modifier Tests (6 files)
- `Data/Modifiers/ChainModifier.test.ts`
- `Data/Modifiers/FilterModifier.test.ts`
- `Data/Modifiers/InvertModifier.test.ts`
- `Data/Modifiers/MathModifier.test.ts`
- `Data/Modifiers/RangeModifier.test.ts`
- `Data/Modifiers/SortModifier.test.ts`

#### Connector Tests (3 files)
- `Data/Connectors/CSVConnector.test.ts`
- `Data/Connectors/JSONConnector.test.ts`
- `Data/Connectors/DataConnector.test.ts`

#### Converter Tests (1 file)
- `Data/Converters/DataConverter.test.ts`

#### Core Data Tests (3 files)
- `Data/DataTable.test.ts`
- `Data/DataPool.test.ts`
- `Data/DataCursor.test.ts`

### Dashboards SerializeHelper Tests (7 files)
- `Dashboards/SerializeHelper/DataTableHelper.test.ts`
- `Dashboards/SerializeHelper/CSVConnectorHelper.test.ts`
- `Dashboards/SerializeHelper/JSONConnectorHelper.test.ts`
- `Dashboards/SerializeHelper/HTMLTableConnectorHelper.test.ts`
- `Dashboards/SerializeHelper/GoogleSheetsConnectorHelper.test.ts`
- `Dashboards/SerializeHelper/DataCursorHelper.test.ts`
- `Dashboards/SerializeHelper/DataConverterHelper.test.ts`

### Language Modules Tests (1 file)
- `lang-modules.test.ts`

### Utilities Tests (2 files)
- `Delaunay.test.ts`
- `Utilities.test.ts`

### Global Tests (3 files)
- `global-dom.test.ts`
- `global-utils.test.ts`
- `modules.test.ts`

## Completed Migrations (Playwright)

These tests were migrated from QUnit/Karma to Playwright:

### Data/Connectors (2 files)
- `tests/dashboards/html-table-connector.spec.ts` - HTMLTableConnector and HTMLTableConverter tests
- `tests/dashboards/google-sheets-connector.spec.ts` - GoogleSheetsConnector tests (with mocked API)

### Dashboards/Component (migrated to `tests/dashboards/components.spec.ts`)
- `Component helpers` test - getComponentById, getComponentByCellId
- `Board without data connectors and HighchartsComponent update` test
- `Board with data connectors and HighchartsComponent update` test
- `HighchartsComponent resizing` test
- `Data columnAssignment` test
- `JSON data with columnIds and columnAssignment` test
- `Crossfilter with single Navigator setExtremes` test
- `Crossfilter with string values (multiple navigators)` test (skipped - race condition)
- `component resizing` test (HTML component)
- `HTML Component created with elements and html string` test
- `KPI Component updating` test

### Dashboards/Layout (migrated to `tests/dashboards/layout.spec.ts`)
- `Components in layout with no row style` test
- `Components in rows with set height` test
- `Components in layout with set width` test
- `Nested layouts serialization` test
- `Reserialized cell width` test
- `IDs of rows, cells and layouts` test
- `Board destroy with custom HTML` test

### Dashboards/Synchronization (migrated to `tests/dashboards/synchronization.spec.ts`)
- `Sync events leak in updated components` test
- `Custom sync handler & emitter` test
- `There should be no errors when syncing with chart with different extremes` test

### Core/Chart
- `tests/highcharts/chart/chart.spec.ts` - Core chart tests
- `tests/highcharts/chart/reflow.spec.ts` - Chart reflow tests

### Core/Series
- `tests/highcharts/series/series-marker-clusters.spec.ts` - Series marker clusters tests
- `tests/highcharts/series/negative-color.spec.ts` - Negative color tests

### Core/Globals (migrated to `tests/highcharts/globals.spec.ts`)
- `Highcharts object is available via script tag` test
- Note: ESM loading test removed (fixture doesn't handle ESM paths correctly)

### Masters/Modules (migrated to `tests/highcharts/boost/boost.spec.ts`)
- `Highcharts boost composition` test
- `Boost module creates chart with large data` test

### Grid Tests
Grid tests have been migrated to Playwright and organized into three directories:
- **Grid Pro** (`tests/grid/grid-pro/`) - 17 test files covering Grid Pro-specific functionality
- **Grid Lite** (`tests/grid/grid-lite/`) - 11 test files covering Grid Lite-specific functionality
- **Shared** (`tests/grid/shared/`) - 14 test files covering common functionality between Grid Pro and Lite

## Migration Patterns

### Import Path Changes
```typescript
// Karma (JS)
import DataTable from '/base/code/es-modules/Data/DataTable.js';

// Node.js (TS)
import DataTable from '../../../ts/Data/DataTable';
```

### Test Framework Changes
```typescript
// Karma (QUnit)
QUnit.test('test name', function (assert) {
    assert.deepEqual(a, b, 'message');
    assert.strictEqual(a, b, 'message');
});

// Node.js (node:test)
import { describe, it } from 'node:test';
import { deepStrictEqual, strictEqual } from 'node:assert';

describe('Suite', () => {
    it('test name', () => {
        deepStrictEqual(a, b, 'message');
        strictEqual(a, b, 'message');
    });
});
```

### Formula Parsing
```typescript
// Karma
Formula.parseFormula(str)

// Node.js (explicit flag for alternate behavior)
Formula.parseFormula(str, false)
```

### Async Handling
```typescript
// Modifiers return Promises - must await
await table.setModifier(modifier);
```

### Sparse Array Comparisons
```typescript
// deepStrictEqual fails on sparse arrays - use individual checks
strictEqual(column[0], expected[0]);
strictEqual(column[1], expected[1]);
// ... etc
```

### Playwright Test Patterns
```typescript
// Karma (QUnit with DOM)
const tableElement = createElement('div');
tableElement.innerHTML = tableHTML;
const connector = new HTMLTableConnector({ htmlTable: tableElement });

// Playwright
test('test name', async ({ page }) => {
    await page.setContent(`
        <!DOCTYPE html>
        <html>
            <head>
                <script src="https://code.highcharts.com/highcharts.src.js"></script>
                <script src="https://code.highcharts.com/modules/data-tools.src.js"></script>
            </head>
            <body>
                <div id="container">${tableHTML}</div>
            </body>
        </html>
    `, { waitUntil: 'networkidle' });

    const result = await page.evaluate(async () => {
        const Highcharts = (window as any).Highcharts;
        const HTMLTableConnector = Highcharts.DataConnector.types.HTMLTable;
        // ... test logic
        return { /* results */ };
    });

    expect(result.value).toBe(expected);
});
```

### Accessing Data Classes in Playwright
```typescript
// Connectors are registered via DataConnector.types
const HTMLTableConnector = Highcharts.DataConnector.types.HTMLTable;
const CSVConnector = Highcharts.DataConnector.types.CSV;
const JSONConnector = Highcharts.DataConnector.types.JSON;
const GoogleSheetsConnector = Highcharts.DataConnector.types.GoogleSheets;

// Converters are registered via DataConverter.types
const HTMLTableConverter = Highcharts.DataConverter.types.HTMLTable;
const CSVConverter = Highcharts.DataConverter.types.CSV;

// Modifiers are registered via DataModifier.types
const ChainModifier = Highcharts.DataModifier.types.Chain;
```

### Dashboards Plugin Registration
```typescript
// When using Highcharts with Dashboards, connect the plugin:
const Highcharts = (window as any).Highcharts;
const Dashboards = (window as any).Dashboards;

Dashboards.HighchartsPlugin.custom.connectHighcharts(Highcharts);
Dashboards.PluginHandler.addPlugin(Dashboards.HighchartsPlugin);

// For Grid integration:
const Grid = (window as any).Grid;
Dashboards.GridPlugin.custom.connectGrid(Grid);
Dashboards.PluginHandler.addPlugin(Dashboards.GridPlugin);
```

### Required Modules for Dashboards
```html
<!-- Basic Dashboards with layout (required for GUI-based components) -->
<script src="https://code.highcharts.com/dashboards/dashboards.src.js"></script>
<script src="https://code.highcharts.com/dashboards/modules/layout.src.js"></script>

<!-- With Highcharts integration (for Highcharts/KPI components with charts) -->
<script src="https://code.highcharts.com/highcharts.src.js"></script>
<script src="https://code.highcharts.com/dashboards/dashboards.src.js"></script>
<script src="https://code.highcharts.com/dashboards/modules/layout.src.js"></script>

<!-- With Grid integration -->
<script src="https://code.highcharts.com/grid/grid-pro.js"></script>
<link rel="stylesheet" href="https://code.highcharts.com/css/grid-pro.css">
```

## Known Issues

### Crossfilter Timing/Race Condition

The "Crossfilter with string values" test in `tests/dashboards/components.spec.ts` is skipped due to a discovered timing issue:

**Problem**: When two Navigator components both call `setExtremes()`, the FilterModifier conditions are **replaced** rather than **accumulated**. The test expects 4 conditions (2 from each navigator), but only 2 conditions (from the last navigator) are present.

**Debug Findings**:
- `tableChanged` events fire correctly (2-8 times depending on timing)
- `conditionsLength` stays at 2 instead of reaching 4
- Final conditions only contain the Category column filter, not the Revenue filter

**Root Cause**: The issue appears to be in `ts/Dashboards/Components/NavigatorComponent/NavigatorSyncs/NavigatorCrossfilterSync.ts`:
- The sync uses a 50ms debounce (`U.debounce(() => table.setModifier(modifier), 50)`)
- `table.setModifier()` is async and returns a Promise
- When both navigators call setExtremes close together, the second call may overwrite conditions before the first completes

**Original Karma Test**: Has `assert.timeout(1000)` suggesting the test is timing-sensitive.

**Workaround Options**:
1. Test single Navigator setExtremes (which works - produces 2 conditions)
2. Add significant delays between setExtremes calls
3. Test FilterModifier condition accumulation directly in Node.js

**Files Involved**:
- `tests/dashboards/components.spec.ts` - Skipped test
- `test/typescript-karma/Dashboards/Component/highcharts.test.js` - Original Karma test
- `ts/Dashboards/Components/NavigatorComponent/NavigatorSyncs/NavigatorCrossfilterSync.ts` - Sync implementation

## Running Tests

```bash
# Run Node.js tests
npm run test-node

# Run Playwright tests (unit tests via QUnit bridge)
npx playwright test --project=setup-highcharts --project=qunit

# Run Playwright tests (native Playwright tests, includes timezone tests)
npx playwright test --project=setup-highcharts --project=highcharts

# Run Playwright tests (dashboards)
npx playwright test --project=setup-dashboards --project=dashboards

# Run all tests
npm test
```

## Karma to Playwright Migration

Unit tests (`samples/unit-tests/`) and visual comparison tests now run through
Playwright. The visual project uses Chromium and automatically discovers
eligible samples using the shared exclusions. Use `VISUAL_TEST_REFERENCE=1`
when generating references and leave it unset when comparing candidates.
`VISUAL_TEST_PATH` filters focused local runs by path substring.

### What Changed

1. **`gulp test` command** - Routes unit tests to Playwright via the QUnit
   runner. The retired `--visualcompare` and `--reference` flags are rejected;
   use `npm run test:pw:visual` for visual tests.

2. **npm scripts** - Updated to use Playwright:
   - `npm test` - Runs all Playwright tests

3. **Timezone tests** - Now use Playwright's browser timezone emulation instead
   of changing system timezone. See `tests/qunit/timezone.spec.ts`.

4. **BrowserStack** - Removed. Playwright's built-in Chromium, Firefox, and
   WebKit browsers provide cross-browser coverage.

5. **S3 reference management** - Removed the reference reset and result upload
   tasks. PR references are generated from master. Nightly references advance
   after each successful run through the Visual Review API.

### Shared Karma Compatibility Files

The visual runner still uses the shared exclusions and compatibility helpers in
`test/karma-files.json`, `test/karma-setup.js`, and
`test/karma-product-tests.js`. These files remain part of the test harness; this
does not mean that visual tests use the Karma runner.

### Removed Karma Features

- **Console log capture** - The Karma test runner wrote browser console output
  to `test/console.log`, which was read and summarized after tests completed.
  This has been removed from `gulp test` since Playwright doesn't use this file.
  Playwright captures console output differently (via `page.on('console')`).

## File Structure

```
test/ts-node-unit-tests/tests/
├── Data/
│   ├── Connectors/
│   │   ├── CSVConnector.test.ts
│   │   ├── JSONConnector.test.ts
│   │   └── DataConnector.test.ts
│   ├── Converters/
│   │   └── DataConverter.test.ts
│   ├── Formula/
│   │   ├── Functions/ (18 files)
│   │   ├── Operators/ (5 files)
│   │   ├── Parse.test.ts
│   │   ├── Range.test.ts
│   │   └── Reference.test.ts
│   ├── Modifiers/ (6 files)
│   ├── DataCursor.test.ts
│   ├── DataPool.test.ts
│   └── DataTable.test.ts
└── Dashboards/
    └── SerializeHelper/ (7 files)

tests/
├── dashboards/
│   ├── components.spec.ts
│   ├── google-sheets-connector.spec.ts
│   ├── grid.spec.ts
│   ├── html-table-connector.spec.ts
│   ├── layout.spec.ts
│   └── synchronization.spec.ts
├── highcharts/
│   ├── boost/
│   │   └── boost.spec.ts
│   ├── chart/
│   │   ├── chart.spec.ts
│   │   └── reflow.spec.ts
│   ├── globals/
│   │   └── globals.spec.ts
│   ├── pointer/
│   │   └── pointer-members.spec.ts
│   ├── polar/
│   │   └── polar.spec.ts
│   ├── series/
│   │   ├── negative-color.spec.ts
│   │   └── series-marker-clusters.spec.ts
│   ├── sonification/
│   │   └── sonification.spec.ts
│   ├── stock-tools/
│   │   ├── stock-tools-bindings.spec.ts
│   │   └── stock-tools-gui.spec.ts
│   ├── svgrenderer/
│   │   └── symbols.spec.ts
│   ├── themes/
│   │   └── themes.spec.ts
│   └── time/
│       └── timezone.spec.ts    # Timezone tests across multiple browser timezones
└── qunit/
    └── qunit.spec.ts           # QUnit bridge for samples/unit-tests
```
