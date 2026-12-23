# Playwright Testing

This directory contains the Playwright test suite for Highcharts products.

## Table of Contents

- [Installation](#installation)
- [Your First Test](#your-first-test)
- [Running Tests](#running-tests)
- [Viewing Results](#viewing-results)
- [Writing Tests](#writing-tests)
  - [Choosing a Test Project](#choosing-a-test-project)
  - [Using createChart](#using-createchart)
  - [Testing with Modules](#testing-with-modules)
  - [Testing Stock Charts](#testing-stock-charts)
  - [Testing Map Charts](#testing-map-charts)
  - [Manual Page Setup](#manual-page-setup)
  - [Using ESM Modules](#using-esm-modules)
  - [Custom Container Element](#custom-container-element)
  - [Adding Custom CSS](#adding-custom-css)
- [Best Practices](#best-practices)
- [Route Rewrites](#route-rewrites)
- [Path Aliases](#path-aliases)
- [Debugging](#debugging)
  - [QUnit browser logs](#qunit-browser-logs)
- [Environment Variables](#environment-variables)
- [Playwright Visual Comparisons](#playwright-visual-comparisons)
- [Dashboards Visual Tests](#dashboards-visual-tests)
- [Lighthouse Audits](#lighthouse-audits)
- [FAQ](#faq)
- [Common Issues](#common-issues)
- [Resources](#resources)

## Installation

```sh
npm ci
```

```sh
# Install Playwright browsers (first time only)
npx playwright install
```

## Your First Test

This section walks you through creating and running a simple test.

### 1. Create the Test File

Create a new file at `tests/highcharts/chart/my-first-test.spec.ts`:

```typescript
import { test, expect, createChart } from '~/fixtures.ts';

test('chart renders with correct title', async ({ page }) => {
    // Create a chart with some basic options
    const chart = await createChart(page, {
        title: { text: 'Hello Highcharts' },
        series: [{
            type: 'line',
            data: [1, 3, 2, 4]
        }]
    });

    // Verify the title rendered correctly
    const title = await chart.evaluate(c => c.title.textStr);
    expect(title).toBe('Hello Highcharts');
});
```

### 2. Run the Test

```sh
npx playwright test tests/highcharts/chart/my-first-test.spec.ts
```

You should see output indicating the test passed.

### 3. Understanding the Code

- **`test('...', async ({ page }) => { ... })`** - Defines a test. The `page` object is Playwright's representation of a browser tab.

- **`createChart(page, options)`** - A helper function that loads Highcharts in the browser and creates a chart with the given options. It returns a handle to the chart object.

- **`chart.evaluate(c => ...)`** - Runs a function inside the browser and returns the result. The `c` parameter is the actual Highcharts chart instance. Use this to inspect chart properties or call chart methods.

- **`expect(...).toBe(...)`** - Playwright's assertion syntax. If the values don't match, the test fails.

### 4. Try Interactive Mode

Run your test with the UI to see what's happening:

```sh
npx playwright test tests/highcharts/chart/my-first-test.spec.ts --ui
```

Or run in headed mode to watch the browser:

```sh
npx playwright test tests/highcharts/chart/my-first-test.spec.ts --headed
```

## Running Tests

### By Project

```sh
npx playwright test --project=highcharts
npx playwright test --project=dashboards
npx playwright test --project=qunit
npx playwright test --project=internal
npx playwright test --project=visual [--update-snapshots]
npx playwright test --project=dashboards-visual [--update-snapshots=all]
LIGHTHOUSE_RUN=actual npx playwright test --project=lighthouse
```

Available projects include browser variants:

- `highcharts`, `highcharts-firefox`, `highcharts-webkit`
- `dashboards`, `dashboards-firefox`, `dashboards-webkit`
- `qunit`, `qunit-firefox`
- `visual`, `dashboards-visual`, `lighthouse`, `internal`

See [Choosing a Test Project](#choosing-a-test-project) for test placement and
commands for the internal harness tests.

### By File

```sh
npx playwright test tests/highcharts/themes/themes.spec.ts
```

### Interactive Modes

```sh
# UI mode (interactive test explorer)
npx playwright test --ui

# Headed mode (see browser)
npx playwright test --project=highcharts --headed

# Debug mode (step through tests)
npx playwright test --project=highcharts --debug
```

## Viewing Results

```sh
# Open HTML report after test run
npx playwright show-report
```

## Writing Tests

### Choosing a Test Project

Choose the project by the behavior being tested:

| Behavior | Location / project |
|---|---|
| Highcharts, Dashboards or Grid product behavior | The corresponding product directory and project |
| Fixtures, test utilities or the visual capture harness | `tests/internal/`, project `internal` |
| Sample SVG generation and comparison with references | `tests/visual/`, project `visual` |

For example, [visual-boost.spec.ts](internal/visual-boost.spec.ts) verifies that
capture waits for boost drawing, handles overlapping draws and times out when
drawing stalls. It belongs to `internal` because it checks the test harness's
behavior. The sample comparison runner remains in
[visual.spec.ts](visual/visual.spec.ts).

Run these commands from the repository root:

```sh
# All internal tests, including their product build dependencies
npm run test:pw:internal

# Only the boost capture harness regressions (build dependencies run by default)
npx playwright test tests/internal/visual-boost.spec.ts --project=internal
```

Use `--no-deps` on the focused command only when the required product output is
already built and current.

**CI coverage:** The [Test tooling workflow](../.github/workflows/test-tooling.yml)
runs `npm run test:pw:internal` for changes under `tests/internal/`,
`tests/visual/`, `ts/Extensions/Boost/` and `ts/Extensions/BoostCanvas.ts`.
The visual comparison workflow runs `visual` and does not
execute the internal harness tests.

### Using createChart

The `createChart` utility from `fixtures` creates a chart with sensible defaults for testing:

```typescript
const chart = await createChart(
    page,
    { /* Highcharts options */ },
    { /* Options for chart creation */ }
);
```

Available options for `createChart`:

| Option | Default | Description |
|--------|---------|-------------|
| `container` | `'container'` | Container element ID or `ElementHandle` |
| `modules` | `[]` | Highcharts modules to load (e.g., `['modules/exporting.js']`) |
| `chartConstructor` | `'chart'` | Constructor method: `'chart'`, `'stockChart'`, `'ganttChart'`, `'mapChart'` |
| `HC` | `undefined` | Custom Highcharts instance (for ESM usage) |
| `css` | `''` | Custom CSS to inject |
| `applyTestOptions` | `true` | Disable animations and certain features for testing |
| `emulateKarma` | `false` | Load all scripts from karma-files.json |
| `chartCallback` | `undefined` | Callback function passed to the chart constructor |

### Testing with Modules

```typescript
const chart = await createChart(
    page,
    { /* options */ },
    {
        modules: ['modules/exporting.js', 'modules/accessibility.js']
    }
);
```

### Testing Stock Charts

```typescript
const chart = await createChart(
    page,
    {
        rangeSelector: { selected: 1 },
        series: [{ data: [[1, 10], [2, 20], [3, 30]] }]
    },
    { chartConstructor: 'stockChart' }
);
```

### Testing Map Charts

```typescript
const chart = await createChart(
    page,
    {
        chart: { map: 'custom/world' },
        series: [{ data: [['us', 10], ['gb', 20]] }]
    },
    { chartConstructor: 'mapChart' }
);
```

### Manual Page Setup

When you need full control over the page setup (custom HTML, ESM modules, or manual Highcharts loading), you can set up a page manually instead of using `createChart`.

There are two main approaches:

#### Using `page.setContent()`

Inject HTML directly into the page:

```typescript
import { test, expect, setupRoutes } from '~/fixtures.ts';

test('manual page setup', async ({ page }) => {
    // Routes are already set up via the fixture, but you can also call
    // setupRoutes manually if using base test: await setupRoutes(page);

    await page.setContent(`
        <!DOCTYPE html>
        <html>
        <head>
            <script src="https://code.highcharts.com/highcharts.src.js"></script>
            <style>
                #container { width: 600px; height: 400px; }
            </style>
        </head>
        <body>
            <div id="container"></div>
        </body>
        </html>
    `);

    // Wait for Highcharts to load
    await page.waitForFunction(() => !!window.Highcharts);

    // Create chart manually
    const chart = await page.evaluateHandle(() => {
        return window.Highcharts.chart('container', {
            series: [{ data: [1, 2, 3] }]
        });
    });

    // Run assertions
    const pointCount = await chart.evaluate(c => c.series[0].data.length);
    expect(pointCount).toBe(3);
});
```

#### Using `page.goto()`

Navigate to an existing HTML file or URL:

```typescript
import { test, expect } from '~/fixtures.ts';

test('test existing sample', async ({ page }) => {
    // Navigate to a sample page
    await page.goto('/samples/highcharts/demo/line-basic/index.html');

    // Wait for Highcharts to be available
    await page.waitForFunction(() => !!window.Highcharts);

    // Get the chart instance
    const chart = await page.evaluateHandle(() => {
        return window.Highcharts.charts[0];
    });

    // Run assertions
    const title = await chart.evaluate(c => c.title.textStr);
    expect(title).toBeTruthy();
});
```

This is useful when testing existing demos or samples in the repository.

### Using ESM Modules

```typescript
import { test, expect } from '~/fixtures.ts';

test('ESM module setup', async ({ page }) => {
    await page.setContent(`
        <!DOCTYPE html>
        <html>
        <body>
            <div id="container"></div>
        </body>
        </html>
    `);

    // Load Highcharts via ESM and get a handle to it
    const HC = await page.evaluateHandle(async () => {
        const Highcharts = await import(
            'https://code.highcharts.com/esm/highcharts.src.js'
        );
        // Load additional modules
        await import(
            'https://code.highcharts.com/esm/modules/exporting.src.js'
        );
        return Highcharts.default;
    });

    // Create chart using the ESM Highcharts instance
    const chart = await page.evaluateHandle(
        (Highcharts) => {
            return Highcharts.chart('container', {
                title: { text: 'ESM Chart' },
                series: [{ data: [1, 2, 3, 4, 5] }]
            });
        },
        HC
    );

    const title = await chart.evaluate(c => c.title.textStr);
    expect(title).toBe('ESM Chart');
});
```

You can also pass a pre-loaded Highcharts instance to `createChart`:

```typescript
import { test, expect, createChart } from '~/fixtures.ts';

test('createChart with ESM', async ({ page }) => {
    await page.setContent('<div id="container"></div>');

    // Load Highcharts with indicators via ESM
    const HC = await page.evaluateHandle(async () => {
        await import(
            'https://code.highcharts.com/esm/modules/stock-tools.src.js'
        );
        return (await import(
            'https://code.highcharts.com/esm/indicators/indicators-all.src.js'
        )).default;
    });

    const chart = await createChart(
        page,
        {
            series: [{
                type: 'line',
                data: [1, 2, 3, 4, 5]
            }]
        },
        { HC }
    );

    expect(await chart.evaluate(c => c.series.length)).toBe(1);
});
```

### Custom Container Element

```typescript
import { test, expect, createChart } from '~/fixtures.ts';

test('custom container element', async ({ page }) => {
    await page.setContent('<div class="my-chart-wrapper"></div>');

    const container = await page.locator('.my-chart-wrapper').elementHandle();

    const chart = await createChart(
        page,
        {
            series: [{ data: [1, 2, 3] }]
        },
        { container }
    );

    const renderedTo = await chart.evaluate(
        c => c.renderTo.className
    );
    expect(renderedTo).toBe('my-chart-wrapper');
});
```

### Adding Custom CSS

```typescript
import { test, expect, createChart } from '~/fixtures.ts';

test('chart with custom CSS', async ({ page }) => {
    const chart = await createChart(
        page,
        {
            series: [{ data: [1, 2, 3] }]
        },
        {
            css: `
                #container {
                    width: 800px;
                    height: 600px;
                    border: 1px solid #ccc;
                }
            `
        }
    );

    const width = await chart.evaluate(c => c.chartWidth);
    expect(width).toBe(800);
});
```

### Shared Helpers

Helpers for tests that drive a page like a user are in `tests/helpers.ts`;
chart, stock tools and annotation helpers are in `tests/highcharts/helpers.ts`.

## Best Practices

### Keep Tests Isolated

By default, each test gets a fresh browser context. This ensures tests don't affect each other and can run in parallel. Prefer this approach for most tests:

```typescript
test('first test', async ({ page }) => {
    // Fresh browser context
});

test('second test', async ({ page }) => {
    // Another fresh browser context
});
```

Use `test.describe` blocks to group related tests and share setup logic via `beforeEach`/`afterEach` hooks:

```typescript
test.describe('axis formatting', () => {
    test.beforeEach(async ({ page }) => {
        // Common setup for all tests in this block
    });

    test('formats date axis correctly', async ({ page }) => {
        // Test code
    });

    test('formats numeric axis correctly', async ({ page }) => {
        // Test code
    });
});
```

### Use Deterministic Data

Avoid `Math.random()` or time-dependent data in tests. Use fixed datasets for reproducible results:

```typescript
// Good - deterministic
const chart = await createChart(page, {
    series: [{ data: [1, 2, 3, 4, 5] }]
});

// Bad - non-deterministic
const chart = await createChart(page, {
    series: [{ data: Array.from({ length: 5 }, () => Math.random() * 100) }]
});
```

### Wait for Async Operations

When testing features that involve async operations (data loading, animations), use explicit waits:

```typescript
// Wait for a condition
await page.waitForFunction(() => {
    const chart = window.Highcharts?.charts[0];
    return chart?.series[0]?.data.length > 0;
});

// Or use expect.poll for assertions that may take time
await expect.poll(async () => {
    return await chart.evaluate(c => c.series[0].data.length);
}).toBeGreaterThan(0);
```

### Write Focused Assertions

Test one thing per assertion for clearer failure messages:

```typescript
// Good - clear what failed
const title = await chart.evaluate(c => c.title.textStr);
expect(title).toBe('My Chart');

const seriesCount = await chart.evaluate(c => c.series.length);
expect(seriesCount).toBe(2);

// Less clear - combines multiple checks
const result = await chart.evaluate(c => ({
    title: c.title.textStr,
    seriesCount: c.series.length
}));
expect(result).toEqual({ title: 'My Chart', seriesCount: 2 });
```

If you need to group related assertions, use `test.step` for better reporting:

```typescript
test('chart configuration', async ({ page }) => {
    const chart = await createChart(page, { /* options */ });

    await test.step('verify title', async () => {
        const title = await chart.evaluate(c => c.title.textStr);
        expect(title).toBe('My Chart');
    });

    await test.step('verify series', async () => {
        const seriesCount = await chart.evaluate(c => c.series.length);
        expect(seriesCount).toBe(2);

        const firstSeriesType = await chart.evaluate(c => c.series[0].type);
        expect(firstSeriesType).toBe('line');
    });
});
```

## Route Rewrites

Tests run offline by default using route rewrites. The test fixture intercepts network requests and serves local files instead, enabling:

- **Offline testing**: No network dependency for faster, more reliable tests
- **Local code testing**: Tests run against your local build in `code/`
- **Consistent data**: Sample data is served from `samples/data/`

### How It Works

When a test requests `https://code.highcharts.com/highcharts.src.js`, the fixture intercepts it and serves `code/highcharts.src.js` from your local repository instead.

### Default Rewrites

The following URL patterns are automatically rewritten:

| Pattern | Local Path | Description |
|---------|------------|-------------|
| `**/code.highcharts.com/**` | `code/` | Highcharts library files |
| `**/code.highcharts.com/connectors/morningstar/**` | `node_modules/@highcharts/connectors-morningstar/` | Morningstar connector |
| `**/**/mapdata/**` | `node_modules/@highcharts/map-collection/` | Map data files |
| `**/{samples/data}/**` | `samples/data/` | Sample data files |
| `https://demo-live-data.highcharts.com/**` | `samples/data/` | Demo live data |
| `https://code.jquery.com/qunit/qunit-<installed-version>.{js,css}` | `node_modules/qunit/qunit/` | Pinned QUnit browser assets |
| `https://fonts.googleapis.com/**` | Empty stylesheet | Google Fonts |
| `**/font-awesome/**` | Empty stylesheet | Font Awesome |
| `**/grid-lite.js`, `**/grid-pro.js` | `code/grid/` | Grid modules |
| `**/grid-lite.css`, `**/grid-pro.css` | `css/grid/` | Grid styles, including jsDelivr's `css/` URLs |
| `/grid-lite/**`, `/grid-pro/**`, `/samples/grid-lite/**`, `/samples/grid-pro/**` | `samples/grid-lite/`, `samples/grid-pro/` | Grid samples; npm asset paths use the library rewrites above |
| `http://localhost/dashboards/**`, `http://localhost/highcharts/**` | `samples/dashboards/`, `samples/highcharts/` | Samples as pages: `demo.html` in `#demo-content`, with `demo.css` and `demo.js` inlined |
| `**/{samples/graphics}/**` | `samples/graphics/` | Sample graphics |
| `**/testimage.png` | `test/testimage.png` | Test image |
| `**/shim.html` | Empty HTML page | Shim page |
| JSON sources from `samples/data/json-sources/index.json` | Various | External API mocks |

### Adding New Rewrites

To add a new rewrite, edit `fixtures.ts` and add a route to the `routes` array in `setupRoutes()`:

```typescript
// In fixtures.ts, inside setupRoutes()
const routes: RouteType[] = [
    // ... existing routes ...
    {
        pattern: '**/my-custom-api.com/**',
        handler: async (route) => {
            const url = route.request().url();
            const localPath = 'samples/data/my-local-data.json';

            try {
                const body = await readFile(join(__dirname, '..', localPath));

                test.info().annotations.push({
                    type: 'redirect',
                    description: `${url} --> ${localPath}`
                });

                await route.fulfill({
                    status: 200,
                    body,
                    contentType: 'application/json'
                });
            } catch {
                await route.abort();
                throw new Error(`Missing local file for ${localPath}`);
            }
        }
    }
];
```

Route handlers receive a `Route` object and should either:
- Call `route.fulfill()` with the response
- Call `route.abort()` to block the request

Always add an annotation to track rewrites in test reports:

```typescript
test.info().annotations.push({
    type: 'redirect',
    description: `${url} --> ${localPath}`
});
```

### Mocking Routes in a Single Test

To mock a route for a specific test without modifying `fixtures.ts`, use Playwright's `page.route()` directly:

```typescript
import { test, expect, createChart } from '~/fixtures.ts';

test('chart with mocked API data', async ({ page }) => {
    // Mock the API endpoint for this test only
    await page.route('**/api.example.com/data.csv', async (route) => {
        await route.fulfill({
            status: 200,
            contentType: 'text/csv',
            body: 'x,y\n1,10\n2,20\n3,15'
        });
    });

    const chart = await createChart(page, {
        data: {
            csvURL: 'https://api.example.com/data.csv'
        },
        series: [{ type: 'line' }]
    });

    const pointCount = await chart.evaluate(c => c.series[0].data.length);
    expect(pointCount).toBe(3);
});
```

To share a mock across multiple tests, use `test.beforeEach()` in a `describe` block:

```typescript
import { test, expect, createChart } from '~/fixtures.ts';

test.describe('charts with mocked API', () => {
    test.beforeEach(async ({ page }) => {
        await page.route('**/api.example.com/data', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([{ x: 1, y: 10 }])
            });
        });
    });

    test('first test', async ({ page }) => {
        // Mock is active here
    });

    test('second test', async ({ page }) => {
        // Mock is active here too
    });
});
```

## Path Aliases

The test suite uses TypeScript path aliases for cleaner imports. These are configured in `tsconfig.json`:

| Alias | Maps To | Example |
|-------|---------|---------|
| `~/` | `tests/` (this folder) | `import { test } from '~/fixtures.ts'` |
| `~code/` | `code/` (build output) | `import type Highcharts from '~code/esm/highcharts.src'` |
| `~ts/` | `ts/` (source files) | `import type Grid from '~ts/Grid/Core/Grid'` |

### Usage Examples

```typescript
// Import from test utilities
import { test, expect, createChart } from '~/fixtures.ts';
import { captureError } from '~/qunit/utils/error-capture.ts';

// Import types from built code
import type Highcharts from '~code/esm/highcharts.src';

// Import types from source
import type Grid from '~ts/Grid/Core/Grid';
```

### Benefits

- **Cleaner imports**: No more `../../` chains
- **Refactoring-friendly**: Moving files doesn't break imports
- **Explicit paths**: Clear where imports come from

## Debugging

### Check console output

Add `--reporter=list` for detailed console output:

```sh
npx playwright test --reporter=list
```

For visual runs, keep the configured reporter list. A command-line
`--reporter` value replaces that list and can remove the visual reporter that
validates complete results and writes `test/visual-test-complete`.

### QUnit browser logs

QUnit reuses Highcharts and a browser page within each worker. Each sample
still runs as a classic script with its own QUnit instance. Samples with
top-level declarations use fresh pages. Set `QUNIT_FRESH_PAGE=1` to isolate
every sample when investigating browser or Highcharts state carried between
samples.

The runner and sample viewer use QUnit’s default timeout of 3 seconds per
case. Use `assert.timeout()` to change it. After QUnit starts, the runner waits
30 seconds for results and can wait up to 5 more seconds during recovery.
Playwright allows 50 seconds for the whole sample, including script loading
and diagnostics. The first sample to use a worker’s shared page gets extra
time to initialize it. Timeout diagnostics name the active case.

Samples that declare QUnit in `demo.details` must register at least one case.
Skipped cases count as registered cases. Chart-only demos can finish with
zero cases. Errors in their scripts or chart destruction fail the sample.
An uncaught error or rejection delivered through a shared sample’s final
teardown turn fails that sample. Playwright can select it with `--last-failed`.
Errors delivered while the shared page is idle between samples fail the worker.
The message names the last active shared sample as a debugging lead. An error
that arrives during the next sample can surface there instead. To rerun the
named sample, use its path and the project that failed, for example:

```sh
QUNIT_TEST_PATH='unit-tests/series-heatmap/marker' npx playwright test --project=qunit-firefox --workers=1
```

If the sample passes alone, repeat the original warm selection and worker
count. A fresh-page run helps check whether the failure needs shared state.

When QUnit tests fail, browser logs are written to per-worker files:

```text
tests/qunit/console-worker-*.log
```

At the end of a run with failures, a note with this path is printed in the console.

### Debug interactively

```sh
# Run with debugger
npx playwright test --debug

# Run specific test with debugger
npx playwright test tests/highcharts/chart/my-test.spec.ts --debug
```

### View trace for failed tests

```sh
# Default config uses retries=0, so traces are not created automatically.
# To capture traces, rerun with retries enabled (non-QUnit projects):
npx playwright test --project=highcharts --retries=1

# Then open a generated trace file from test-results/
npx playwright show-trace test-results/<test-folder>/trace.zip
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `NO_REWRITES` | Skip route rewrites, test against live CDN |
| `QUNIT_TEST_PATH` | Glob-enabled QUnit test path (e.g., `unit-tests/rangeselector/*`) |
| `QUNIT_FRESH_PAGE` | Set to `1` to isolate every QUnit sample on a fresh page |
| `QUNIT_VERBOSE` | Show detailed output for passing QUnit tests |
| `VISUAL_TEST_PATH` | Filter visual tests by one or more path substrings |
| `VISUAL_TEST_MANIFEST` | Select the exact visual sample IDs listed in a JSON manifest; mutually exclusive with `VISUAL_TEST_PATH` |
| `VISUAL_TEST_BATCHES` | Set to `2` for two concurrent batches with separate reused pages (default: `1`) |
| `VISUAL_TEST_REFERENCE` | Set to `1` to write reference SVGs instead of comparing |
| `LIGHTHOUSE_RUN` | `base` or `actual` to run the Lighthouse audits and write their reports; without it they are skipped |

Examples:

```sh
# Run single QUnit test
QUNIT_TEST_PATH=unit-tests/rangeselector/update npx playwright test --project=qunit

# Run single visual test
VISUAL_TEST_PATH=samples/highcharts/demo/line-basic npx playwright test --project=visual

# Run all eligible visual samples
npx playwright test --project=visual

# Test against live CDN
NO_REWRITES=1 npx playwright test
```

## Playwright Visual Comparisons

The `visual` Playwright project (`tests/visual/visual.spec.ts`) renders samples to
SVG, compares them against references, and records a pixel-difference count. It
runs on Chromium only. Discovery includes eligible Highcharts, Stock, Maps, and
Gantt samples by default. It uses the shared visual exclusion list in
`test/visual-test-samples.js` and the `skipTest` and `requiresManualTesting`
sample metadata. Add exceptions to that shared exclusion list. CI compares
the samples present and eligible on both the candidate and pinned master
revisions.
The selected IDs are saved in the workflow artifacts as `visual-samples.json`.
A sample introduced in a PR has no master reference and joins comparisons once
it is present on master. `VISUAL_TEST_PATH` remains a substring filter for
focused local runs. `VISUAL_TEST_MANIFEST` selects exact IDs when a fixed set is
needed and cannot be combined with a path filter. Explicit IDs excluded by the
shared exclusions are rejected.

Set `VISUAL_TEST_BATCHES=2` to split the selected samples into two concurrent
batches, each reusing its own pages. The default remains one batch. For example:

```bash
VISUAL_TEST_BATCHES=2 npm run test:pw:visual
```

Visual runs write `test/visual-test-timing.json` with time before samples and
sample wall time, plus summed sample, capture and comparison durations in
milliseconds. Summed durations overlap when batches run concurrently. Build
work performed while loading setup modules is excluded; measure process wall
time separately. Compare batches using the same `VISUAL_TEST_MANIFEST` and
reference SVGs. Results are collected per sample and merged into the existing
results JSON at the end of the run.

Discovery covers demos and focused API-option samples, including multi-chart
rendering, polar and range series, network diagrams, stock navigation and
indicators, map projections and color axes, and Gantt progress, hierarchy, and
grid columns.
Discovery includes `demo.js` and TypeScript sources. Module-only `demo.mjs`
samples are not loaded. The visual setup builds Highcharts, Dashboards and Grid
in sequence. The runner preloads both Morningstar connector bundles. Dashboard
samples use a separate page with Dashboards and Grid assets so their connector
data layer cannot affect standalone charts.
API-backed samples use recorded responses in `tests/visual/data`; these routes
are limited to the visual project and retain offline execution. Requests match
the recorded URL, method and POST body, including portfolios sharing an endpoint.
See the [fixture provenance](visual/data/README.md) before refreshing those
responses.

Dashboard capture waits for pending XHR requests, initial chart and Grid
renders, and Boost draws in its chart components. It embeds a screenshot of
the complete dashboard in the SVG artifact, covering HTML grids and charts. Sample
cleanup removes sample scripts and styles, including styled-mode CSS, destroys
the dashboard and its components before restoring chart state, and cancels
sample timeouts and animation frames. This prevents earlier styles from
affecting later renders on a reused page. Before each sample, the global palette
stylesheet is removed so the sample's first chart recreates it with its own
palette options. The sample date stays fixed while native timers continue to run.

SVG capture waits for the selected chart's load handler and Boost draws, plus
the sample's initial XHR and fetch downloads. Other charts' Boost draws do not
delay capture. Image markers can delay the load handler, and charts can emit
their load event before CSV data arrives or Boost drawing finishes.
Pending requests share the chart's 10-second readiness timeout. Boost canvas
drawing has a separate 30-second retry budget because large series draw in
chunks across animation frames. Capture waits for overlapping draws but not
for WebGL's asynchronous point processing.
Sample cleanup aborts requests and clears render tracking. Once ready, capture
yields to queued zero-delay sample updates and checks readiness again. Empty
datasets remain valid.

Capture prefers the chart rendered into `#container`, so asynchronously created
inset charts do not change which SVG is compared. Samples using other container
IDs retain the last non-export chart fallback; renderer-only samples use their
first SVG.

### Workflow

Run the two commands in order for the same checkout or selected sample:

**1. Generate the references** (write once, or to refresh):

```sh
VISUAL_TEST_REFERENCE=1 \
npx playwright test tests/visual/visual.spec.ts --project=visual
```

This writes `samples/<path>/reference.svg` files and exits. References are
generated locally and are ignored by Git. Reference mode does not produce
candidate output, results JSON, or a completion marker. Re-running it overwrites
the existing files, so only run this intentionally.

**2. Run the candidate comparison**:

```sh
npx playwright test tests/visual/visual.spec.ts --project=visual
```

For a focused local run, generate and compare one sample with
`VISUAL_TEST_PATH=samples/highcharts/demo/area-missing`. The path value is matched
as a substring, while optional manifest entries are exact sample IDs.

### Outputs

| File | Written when |
|------|-------------|
| `samples/<path>/reference.svg` | Reference mode only |
| `samples/<path>/candidate.svg` | Candidate mode, numeric difference > 0 or a listed reference failure |
| `samples/<path>/diff.gif` | Candidate mode, numeric difference > 0 |
| `test/visual-test-results.json` | Candidate mode, always (pixel counts for comparable samples only) |
| `test/visual-test-errors.log` | Any sample or terminal error during the run |
| `test/visual-reference-failures.json` | Completed Playwright reference runs; `[]` when no sample failed |
| `test/visual-test-complete` | Candidate mode, after every selected sample finishes, including completed sample errors |

### Failure semantics

A **numeric pixel difference** recorded in `test/visual-test-results.json` is
diagnostic and does not itself fail the Playwright run. The following conditions
are failures:

- The sample script throws or the chart does not load within the timeout
- The browser context or Playwright process terminates unexpectedly
- `reference.svg` is absent when candidate mode is run, except for samples listed
  in `test/visual-reference-failures.json`, which must still render successfully
  and produce a fresh `candidate.svg` but have no pixel comparison
- Candidate execution errors, unlisted reference errors, and terminal reference
  failures fail CI. Listed reference failures do not fail the run by themselves
- `test/visual-test-errors.log` is non-empty after the candidate run
- expected results are missing, the selected sample set is invalid, or an
  explicitly requested manifest ID is excluded by the shared exclusions
- `test/visual-test-complete` is absent after the run (indicates the full
candidate run did not finish normally)

A completed sample execution error fails CI and remains in the error log, but
does not prevent the completion signal when all selected samples finish.
Interrupted runs, unexecuted samples, and fixture or browser failures omit the
signal. Completion alone is not permission to publish: the workflow also
requires successful candidate outcomes, no unlisted reference errors, and no
terminal reference failure. Candidate errors must be empty; listed reference
failures are reported as not compared.

Every selected candidate must execute, including samples whose reference failed.
The comparison results and rendered candidates must account for the full selected
sample set. A skipped candidate is an incomplete run. PR comments distinguish a
partial comparison or no comparable samples from a complete comparison.

The CI workflow uploads diagnostics from both revisions and gates the result on
the reference and candidate outcomes plus the candidate completion marker.
Locally these markers are informational.

### Production publishing

After validation, same-repository PR runs use `gulp update-pr-testresults` to
publish the complete result JSON and SVG/GIF artifacts for differing samples to
`https://vrevs.highsoft.com`. Playwright is the production publisher. The
Playwright PR comment identifies the number of compared samples. Manual
workflow runs and fork PRs only upload GitHub Actions diagnostics.

Publishing uses `VISUAL_REVIEW_INGESTION_API_KEY` and the PR head SHA, with
`GITHUB_RUN_ID` supplying both the submission ID and its globally unique run
number. Upload failures fail CI, and GitHub artifacts remain available even if
publishing fails. A numeric visual difference is still a valid completed run and
is published for review.

## Dashboards Visual Tests

The `dashboards-visual` project (`tests/dashboards/visual/`) takes screenshots of
the Dashboards demos with `toHaveScreenshot()`, including edit mode and phone
screen sizes. It runs on Chromium only, after the Highcharts and Dashboards setup
projects. A screenshot passes when up to 1% of its pixels differ from the
reference.

References are written to `tests/dashboards/visual/demos.spec.ts-snapshots/`,
which is ignored by Git. To check a change, take the references on the revision
to compare with, then run the tests on the change:

```sh
# On the reference revision
npx playwright test --project=dashboards-visual --update-snapshots=all

# On the change
npx playwright test --project=dashboards-visual
npx playwright show-report
```

The HTML report shows the expected, actual and diff screenshots.

### CI

The `dashboards-visual-test.yml` workflow runs on pull requests to `master` and
`dash/**` that change Dashboards, Grid, Data, their CSS, their samples or these
tests. It takes the references from a build of the target branch, using the
tests of the pull request and the samples of the target branch. Then it runs the
tests on the pull request.

Differing screenshots don't fail the check. The workflow lists them in the job
summary and in a PR comment with a link to the `dashboards-visual` artifact,
which contains the HTML report and the screenshots. Any other test error fails
the check. Pull requests from forks get no comment.

## Lighthouse Audits

The `lighthouse` project (`tests/lighthouse/`) runs
[Lighthouse](https://developer.chrome.com/docs/lighthouse/overview) performance
audits of Dashboards and Grid demos, one at a time. Lighthouse loads the pages
itself, so route rewrites don't apply: the tests serve the samples, the local
build and copies of used assets from their own HTTP server.

The audits run only with `LIGHTHOUSE_RUN`, so run the project alone: other
projects running alongside skew the timings. A test fails if the demo doesn't
render, or if its performance score is more than 0.03 below the `base` report in
`tmp/lighthouseReports/`. To check a change:

```sh
# On the reference revision
LIGHTHOUSE_RUN=base npx playwright test --project=lighthouse

# On the change
LIGHTHOUSE_RUN=actual npx playwright test --project=lighthouse
node .github/scripts/lighthouseCompare.mjs --reportsDir tmp/lighthouseReports
```

Add `--grep @dashboards` or `--grep @grid` to audit one product. In CI, the
`dashboards-lighthouse-test.yml` and `grid-lighthouse-test.yml` workflows
compare the target branch with the pull request like the Dashboards visual
tests, and post the metrics in a PR comment. They don't block a pull request.

## FAQ

### How do I stop tests after the first failure?

Use the `-x` flag to stop immediately after the first test failure:

```sh
npx playwright test -x
```

For more control, use `--max-failures` to stop after N failures:

```sh
# Stop after 3 failures
npx playwright test --max-failures=3
```

### What reporters are available?

Playwright supports multiple reporters. Use `--reporter` to specify one or more (comma-separated):

```sh
# List reporter - shows each test on its own line
npx playwright test --reporter=list

# Dot reporter - minimal output, one dot per test
npx playwright test --reporter=dot

# Line reporter - shows currently running test
npx playwright test --reporter=line

# HTML reporter - generates an interactive HTML report
npx playwright test --reporter=html

# JSON reporter - outputs results as JSON
npx playwright test --reporter=json

# JUnit reporter - outputs JUnit XML format
npx playwright test --reporter=junit
```

You can combine reporters:

```sh
# Show list output and generate HTML report
npx playwright test --reporter=list,html
```

The default configuration uses multiple reporters:

- Line reporter locally (`line`) or dot reporter in CI (`dot`)
- HTML reporter (`playwright-report/`)
- Custom QUnit browser-log note reporter
- Custom visual completion reporter (`tests/visual/visual-reporter.ts`)

For visual runs, retain all configured reporters. Passing `--reporter` replaces
the configuration, so omitting the visual reporter prevents completion
validation.

View the HTML report with:

```sh
npx playwright show-report
```

### How do I get verbose output for QUnit tests?

By default, QUnit tests only output details for failing tests. To see output for each passing test, set the `QUNIT_VERBOSE` environment variable:

```sh
QUNIT_VERBOSE=true npx playwright test --project=qunit
```

This shows timing information and test counts for each passing test file.

## Common Issues

### "Browser not installed"

```sh
npx playwright install
```

### Flaky tests

Tests run offline by default. If you see flaky behavior, check:

- Animations are disabled (automatic with `createChart`)
- Data is deterministic (avoid `Math.random()`)
- Timing-sensitive operations use `waitForFunction` or `expect.poll`

### Missing local files

If you see errors about missing local files, ensure you have built the project:

```sh
npx gulp
```

## Resources

- [Playwright Documentation](https://playwright.dev)
- [Playwright Test API](https://playwright.dev/docs/api/class-test)
- [Playwright Assertions](https://playwright.dev/docs/api/class-genericassertions)
- [Playwright Locators](https://playwright.dev/docs/locators)
- [Highcharts API Reference](https://api.highcharts.com)
