---
sidebar_label: "Filtering"
description: >-
  Enable popup or inline column filters, select operators by data type, set
  initial rules, limit available choices, combine filters across columns, and
  control filtering through the API.
---

# Column filtering

Column filtering lets end users narrow visible rows by applying filter operators to individual columns.

Each column filter operates independently. When multiple columns have active filters, only rows that satisfy **all** filter rules are shown (logical **AND** across columns).

With the default local data model, filtering is applied client-side on the
loaded data. In Grid Pro, you can use `providerType: 'remote'` when filter
state should be handled by the server instead. Read more in [Server-side data handling](https://www.highcharts.com/docs/grid/data-handling/serverside).

## Enabling filtering

Filtering is configured per column using the `filtering` option. By default, filtering is disabled.

You can enable filtering on individual columns:

```js
columns: [{
    id: 'price',
    filtering: {
        enabled: true
    }
}]
```

Or enable it for all columns using `columnDefaults`:

```js
columnDefaults: {
    filtering: {
        enabled: true
    }
}
```

Filtering can still be disabled for specific columns even when enabled globally.

## Filter UI modes

The Grid provides two user interface modes for column filtering.

### Popup mode (default)

By default, a filter icon appears in the column header. Clicking the icon opens a popup where users can select an operator and enter a value.

This mode keeps the table compact and is suitable when filtering is used occasionally.

```js
columnDefaults: {
    filtering: {
        enabled: true
    }
}
```

### Inline mode

When `inline` is set to `true`, filter controls are rendered in a dedicated row below the column headers. Filters are always visible and immediately accessible.

```js
columnDefaults: {
    filtering: {
        enabled: true,
        inline: true
    }
}
```

Inline mode works well for data-heavy tables where filtering is a primary interaction.

## Hiding the operator select

When `hideOperatorSelect` is `true`, the operator `<select>` is not rendered
in inline or popup filtering. Filtering uses a fixed operator:

* the first operator for the column `dataType`, or
* the first entry in `filtering.operators` when that list is set, or
* `filtering.rule.operator` when it is valid for the column.

End users cannot change the operator in the UI. Update
`filtering.rule.operator` programmatically (for example via `grid.update()`)
to switch operators.

When `filtering.operators` contains a single entry, `hideOperatorSelect`
defaults to `true`. Set it to `false` explicitly to show the select anyway.

For `boolean` columns the operator select is the only inline control, so
hiding it removes all interactive filtering in the cell; use `filtering.rule`
or `grid.update()` instead.

```js
columnDefaults: {
    filtering: {
        enabled: true,
        inline: true,
        hideOperatorSelect: true
    }
},
columns: [{
    id: 'product',
    // Uses default string filtering operator: contains
}, {
    id: 'stock',
    filtering: {
        operators: ['greaterThan', 'lessThan']
        // Uses greaterThan (first in operators)
    }
}, {
    id: 'price',
    filtering: {
        operators: ['greaterThan']
    }
}]
```

See also: [Inline filtering with hidden operator select](https://www.highcharts.com/samples/grid/options/inline-filtering-hide-select).

## Debouncing filter input

`filtering.debounce` sets how many milliseconds the Grid waits after the last
keystroke before it applies the filter. Each keystroke restarts the delay, so
the filter is applied once when the user stops typing. This avoids a query per
keystroke, which matters most with remote data. Changing the operator applies
the filter immediately.

Grids with remote data use a 300 ms delay by default. Grids with local data
filter on every keystroke (`0`).

```js
columnDefaults: {
    filtering: {
        enabled: true,
        debounce: 500
    }
}
```

See also: [Debounced filtering](https://www.highcharts.com/samples/grid/options/filtering-debounce).

## Minimum input length

`filtering.minLength` sets how many characters the filter input needs before
the filter is applied. This is useful for APIs that reject short queries.
Shorter input clears the column filter, so deleting characters below the
minimum removes the filter instead of keeping the last one. With
`filtering.debounce`, the delay only starts once the input is long enough.

```js
columnDefaults: {
    filtering: {
        enabled: true,
        minLength: 3
    }
}
```

See also: [Minimum filter input length](https://www.highcharts.com/samples/grid/options/filtering-min-length).

## Validation rules __grid_pro__

`filtering.validationRules` sets rules the filter input has to pass before the
filter is applied, for APIs that only accept values in a given format. Input
that fails a rule clears the column filter, like input shorter than
`filtering.minLength`, and the input is marked with `aria-invalid`.

The rules use the same format as
[cell editing validation](https://www.highcharts.com/docs/grid/editing/validation):
a built-in rule key or an object with a custom `validate` callback. The
callback gets the column as `this`, and an object with `value` (parsed by the
column data type), `rawValue` and `operator`. The `unique` and
`ignoreCaseUnique` rules are not supported for filters.

```js
columns: [{
    id: 'sku',
    filtering: {
        validationRules: [{
            validate: ({ rawValue }) => /^[A-Z]{3}-\d{3}$/.test(rawValue)
        }]
    }
}]
```

Rules run on values typed in the filter input, not on filters set through
options or the API.

See also: [Filtering validation rules](https://jsfiddle.net/gh/get/library/pure/highcharts/highcharts/tree/master/samples/grid-pro/options/filtering-validation-rules/).

## Filter operators by data type

Available filter operators depend on the column’s `dataType`.
If not specified, the data type is inferred automatically.

Active filters should always be configured with `filtering.rule.operator` and
`filtering.rule.value`.

### String columns

* `contains`
* `doesNotContain`
* `equals`
* `doesNotEqual`
* `beginsWith`
* `endsWith`
* `empty`
* `notEmpty`

```js
columns: [{
    id: "product",
    dataType: "string", // in most cases not needed
    filtering: {
        rule: {
            operator: "contains",
            value: "Apple"
        }
    }
}]
```

### Number columns

* `equals`
* `doesNotEqual`
* `greaterThan`
* `greaterThanOrEqualTo`
* `lessThan`
* `lessThanOrEqualTo`
* `empty`
* `notEmpty`

```js
columns: [{
    id: "price",
    dataType: "number", // in most cases not needed
    filtering: {
        rule: {
            operator: "greaterThan",
            value: 2.0
        }
    }
}]
```

### DateTime columns

* `equals`
* `doesNotEqual`
* `greaterThan`
* `greaterThanOrEqualTo`
* `lessThan`
* `lessThanOrEqualTo`
* `empty`
* `notEmpty`

DateTime columns use the **same operator keys** as number columns. The filter UI
shows date-specific labels by default. Customize them with
`lang.columnFilteringDateTimeOperators` (see
[Internationalization](https://www.highcharts.com/docs/grid/internationalization)).

| Operator (in config and API) | Default UI label |
|--------------------------------|------------------|
| `equals` | On |
| `doesNotEqual` | Not on |
| `greaterThan` | After |
| `greaterThanOrEqualTo` | On or after |
| `lessThan` | Before |
| `lessThanOrEqualTo` | On or before |

The `empty` and `notEmpty` operators use labels from
`lang.columnFilteringOperators`, not from `columnFilteringDateTimeOperators`.

```js
columns: [{
    id: "date",
    dataType: "datetime", // in most cases not needed
    filtering: {
        rule: {
            operator: "greaterThan",
            value: "2023-01-01"
        }
    }
}]
```

Filter values can be an ISO date string (`YYYY-MM-DD`) or a numeric timestamp.

The operators `before` and `after` are deprecated. Use `lessThan` and
`greaterThan` instead.

### Boolean columns

* `all`
* `true`
* `false`
* `empty`

```js
columns: [{
    id: "inStock",
    dataType: "boolean",
    filtering: {
        enabled: true,
        rule: {
            operator: "true"
        }
    }
}]
```

## Restricting available operators

You can limit which operators appear in the filter UI for a column using
`filtering.operators`:

```js
columns: [{
    id: 'weight',
    filtering: {
        enabled: true,
        operators: ['greaterThan', 'lessThan'],
        rule: {
            operator: 'greaterThan',
            value: 100
        }
    }
}]
```

## Initial filters

You can define initial filter rules in the grid configuration. These filters are applied immediately when the grid is rendered.

```js
columns: [{
    id: 'product',
    filtering: {
        enabled: true,
        rule: {
            operator: 'contains',
            value: 'Apple'
        }
    }
}, {
    id: 'price',
    filtering: {
        enabled: true,
        rule: {
            operator: 'greaterThanOrEqualTo',
            value: 2
        }
    }
}, {
    id: 'date',
    filtering: {
        enabled: true,
        rule: {
            operator: 'greaterThan',
            value: '2023-01-01'
        }
    }
}]
```

This example shows:

* A text filter on the `product` column
* A numeric filter on the `price` column
* A date filter on the `date` column using `greaterThan` (not the deprecated
  `after` operator)
* All filters applied together (AND logic)

## Mixing filter UI modes

You can mix inline and popup filtering across columns:

```js
columns: [{
    id: 'product',
    filtering: {
        enabled: true,
        inline: true
    }
}, {
    id: 'price',
    filtering: {
        enabled: true
        // popup mode
    }
}]
```

This allows you to prioritize frequently used filters while keeping others compact.

## Disabling filtering per column

Filtering can be disabled for specific columns even when enabled globally:

```js
columnDefaults: {
    filtering: {
        enabled: true
    }
},
columns: [{
    id: 'id',
    filtering: {
        enabled: false
    }
}]
```

The filtering UI will not be rendered for disabled columns.

## Single-column filtering

By default, several columns can be filtered at once. Set
`filtering.multiColumn` to `false` when filters must not be combined, for
example when the data source can only filter on one column at a time, or when
a filter selects a view that should replace the previous one.

```js
columnDefaults: {
    filtering: {
        enabled: true,
        multiColumn: false
    }
}
```

Applying a filter then clears the filters on all other columns. Clearing a
filter leaves the other columns unchanged.

The option can also be set per column. A filter on a column with
`multiColumn: false` clears every other filter. A filter on any other column
clears only the filters on columns with `multiColumn: false`.

The rule applies when a filter is applied in the UI or through
`column.filtering.set()`. Rules set in the options with `filtering.rule` are
applied as given.

See also: [Single-column filtering](https://www.highcharts.com/samples/grid/options/filtering-multi-column).

## Programmatic filtering

Filters can also be controlled programmatically through the API.

```js
const grid = Grid.grid('container', options);
const productColumn = grid.viewport.getColumn('product');
const dateColumn = grid.viewport.getColumn('date');

// Apply a filter: set(value, operator)
productColumn.filtering.set('Apple', 'contains');

// DateTime columns use greaterThan / lessThan, not after / before
dateColumn.filtering.set('2023-01-01', 'greaterThan');

// Clear the filter
productColumn.filtering.set();
```

This makes it easy to integrate column filtering with external UI controls, such as search fields or custom buttons.

## Deprecated filtering options

The following options are deprecated. Use the replacements in the table below.
Deprecated options may be removed in a future release. If both old and new
options are defined, the new options take precedence.

| Deprecated | Use instead |
|------------|-------------|
| `filtering.condition` | `filtering.rule.operator` |
| `filtering.value` | `filtering.rule.value` |
| `filtering.conditions` | `filtering.operators` |
| `before` (datetime operator) | `lessThan` |
| `after` (datetime operator) | `greaterThan` |
| `lang.columnFilteringConditions` | `lang.columnFilteringOperators` |

```js
// Deprecated:
filtering: {
    conditions: ['greaterThan', 'lessThan'],
    condition: 'greaterThan',
    value: 100
}

// Preferred:
filtering: {
    operators: ['greaterThan', 'lessThan'],
    rule: {
        operator: 'greaterThan',
        value: 100
    }
}
```

## Events __grid_pro__

Filtering triggers two lifecycle events:

* **`beforeFilter`** – fired before filtering is applied
* **`afterFilter`** – fired after the grid has updated

```js
columnDefaults: {
    filtering: {
        enabled: true
    },
    events: {
        beforeFilter() {
            console.log('Filtering column:', this.id);
        },
        afterFilter() {
            console.log('Filter applied:', this.id);
        }
    }
}
```

These events can be used for e.g. logging, analytics, and UI feedback.

## Summary

* Filtering is configured per column using `filtering`
* Active filters use `filtering.rule.operator` and `filtering.rule.value`
* Allowed UI operators can be restricted with `filtering.operators`
* DateTime columns share operator keys with number columns; customize date UI
  labels with `lang.columnFilteringDateTimeOperators`
* Multiple active filters are combined using AND logic, unless
  `filtering.multiColumn` is `false`
* UI can be inline or popup, and mixed per column
* Filter behavior depends on column data type
* Filters can be set initially or controlled programmatically

## Demo

This example creates a grid with filtering enabled for all columns through `columnDefaults`. The grid displays various fruit data with different data types including strings, numbers, booleans, and dates. The weight column has an initial filter set to show only items weighing more than 1000 units, demonstrating how to pre-configure filtering rules. The grouped header structure shows how filtering works with complex column layouts.

<iframe src="https://www.highcharts.com/samples/embed/grid/basic/column-filtering?force-light-theme" allow="fullscreen"></iframe>
