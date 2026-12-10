# Cypress tests

Only the Lighthouse audits for Dashboards and Grid still run in [Cypress](https://docs.cypress.io/): `{dashboards,grid}/performance/`, workflows `dashboards-lighthouse-test.yml` and `grid-lighthouse-test.yml`.

All other tests are in Playwright, see [tests/README.md](../../tests/README.md).

## Running tests locally

Requires a build of the product and `highcharts-utils` on port 3030 (`npx highcharts-utils`). An audit compares a base run with an actual run:

```sh
npx cypress run --config-file test/cypress/grid/lighthouse.config.mjs --browser chrome --env type=base
npx cypress run --config-file test/cypress/grid/lighthouse.config.mjs --browser chrome --env type=actual
```
