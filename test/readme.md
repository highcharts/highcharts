Test Runner
===========

## Unit Tests (Playwright)

Unit tests are now primarily run using Playwright with the QUnit test runner.
All tests in the `samples/unit-tests` directory will run through Playwright.

### Running Tests

```bash
# Run all unit tests via Playwright
npx playwright test --project=setup-highcharts --project=qunit

# Run tests for a specific product
npx gulp test --product Core

# Run tests for modified files (pre-commit)
npx gulp test --modified

# Run all Playwright tests (including dashboards, highcharts, etc.)
npm test
```

For browser selection or individual test paths, use Playwright directly.
`gulp test` rejects the former Karma browser, filtering and reporter options.

Each sample runs as a classic script with a new QUnit instance. Most samples
share a page and Highcharts instance with earlier samples on the same worker.
Changes to nested Highcharts or browser objects can affect later samples.
Adding a top-level declaration can move a sample to a fresh page because a
classic script’s global bindings can survive teardown. The `QUnit page`
annotation in the Playwright report shows which mode each sample used.

For an order-dependent failure, first rerun the original selection with the
same browser and worker count. Running only the failing sample or changing
the worker count can remove the sequence that triggered it. Compare with
`QUNIT_FRESH_PAGE=1` to see whether the failure depends on shared state.
See [QUnit browser logs](../tests/README.md#qunit-browser-logs) for the
other cases that use a fresh page.

### Running Timezone Tests

Timezone tests verify that Highcharts handles time conversions correctly across
different browser timezones:

```bash
npx playwright test --project=setup-highcharts --project=highcharts tests/highcharts/time/
```

## Visual Tests (Playwright)

Visual comparison tests run in Chromium through Playwright. Install the
Playwright browser before running them:

```bash
npx playwright install chromium
```

Playwright discovers eligible samples using the shared visual exclusions in
`test/visual-test-samples.js`. Same-repository PR runs publish the Playwright
results to production Visual Review; the latest published run replaces the
current review for that PR. Generate references and compare candidates with:

```bash
VISUAL_TEST_REFERENCE=1 \
npm run test:pw:visual

npm run test:pw:visual
```

`VISUAL_TEST_MANIFEST` selects exact sample IDs. Explicit IDs excluded by the
shared visual exclusions are rejected. A manifest cannot be combined with
`VISUAL_TEST_PATH`, which filters sample paths by substring for focused local
runs. Without a manifest, new eligible samples are discovered automatically.
The former `gulp test --reference` and `gulp test --visualcompare` entrypoints
are retired; use the Playwright commands above. See
[Playwright production publishing](../tests/README.md#production-publishing)
for upload and completion requirements.

## Writing Tests

For debugging, it may be convenient to use the visual [Highcharts Utils].

Tests will run on _pre-commit_ and will block committing in case of failure.

### Features
- *Testing animation*. Animation is by default disabled by
  `Highcharts.setOptions`. For testing animations, `TestUtilities.lolex` is
  available. It emulates animation in sync. Use the utility functions
  `TestUtilities.lolexInstall` before the test and
  `TestUtilities.lolexRunAndUninstall` after (find samples in the test suite).
- *Testing with templates*. Test templates provide generic charts between
  several tests, that can be modified for particular test cases. Use
  `TestTemplate.test` inside a `QUnit.test` with templates found in the
  `test/templates` directory. `TestTemplate` handles most option modifications
  (except functions) and reverse them after each test case, which is faster than
  the classic destruction and creation of charts for each test.

### Optimize for Speed
We want fast running tests. The time it takes to run the test suite is largely
limited by the time it takes to create chart instances. Therefore, we want to
limit the number of charts in the test suite.

- When it feels correct, try reusing an existing chart instance to do your test.
  For example, when writing a test for a regression related to `setExtremes`, we 
  would see in the axis tests if there is a chart where we can run the problem
  code and add an assertion. Of course we shouldn't overdo this - try to find
  the right balance between well organized code and speed.
- Don't create a chart unless you have to. For example, tests for text wrapping
  only needs an `SVGRenderer` instance, colors can test directly against the
  `Color` object, data parsing directly against the `Data` object.

### Troubleshooting
- The shared setup loads the modules and indicators in `test/karma-files.json`
  except sonification, which loads for samples that declare it. A module can
  affect unrelated charts through global hooks. Check this list when tracking
  down an unexpected interaction.
- Also keep in mind, that `TestTemplate` creates additional charts that are kept
  between tests. It is therefore advisable to limit DOM operations to your own
  `Chart.container` element.
- Traditionally, the Highcharts unit tests have a `demo.html` file where the
  tests in `demo.js` run. In Playwright/QUnit, the `demo.html` file is not
  included. If the test depends on things like the width of the container or
  other DOM elements, this must be set up by JavaScript in `demo.js`. A fixed
  size chart is better defined with the `chart.width` option.
- Don't use global variables. ESLint should raise an error on this on
  pre-commit. If several of the tests in the same `demo.js` share a function or
  variables, wrap it all in an IIFE.
- QUnit cases in the same sample share the chart defaults. Restore changes made with
  `Highcharts.setOptions()` before the next case runs.
- In visual tests, `plotOptions` and `callbacks` are reset after each test. If
  other properties of Highcharts are mutated, a file `aftereach.js` can be added
  to reset them. Since the visual tests double as educational demos for the
  public, it is not recommended to have teardown code in `demo.js`.

### Link References
- Highchars Utils: https://github.com/highcharts/highcharts-utils

[Highcharts Utils]: https://github.com/highcharts/highcharts-utils
