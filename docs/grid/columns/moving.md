---
sidebar_label: "Moving"
description: >-
  Let end users reorder Grid Pro columns from the header menu, keep chosen
  columns in place, and read the resulting order back from the options.
---

# Moving columns

Moving columns is a Highcharts Grid Pro feature. When it is enabled, the menu of
a column header offers **Move left** and **Move right**, which change the
position the column is rendered at.

```js
columnDefaults: {
    moving: {
        enabled: true
    }
}
```

Set `columns[].moving.enabled` to turn the actions on or off for a single
column.

## Columns that stay in place

A column that cannot be moved keeps its position also when the columns around it
move, so it separates the columns on one side of it from the ones on the other.
Use it to anchor a column, for example an identifier column that should always
come first:

```js
columnDefaults: {
    moving: {
        enabled: true
    }
},
columns: [{
    id: 'id',
    moving: {
        enabled: false
    }
}]
```

## The resulting order

The order of the columns lives in the
[`header`](https://api.highcharts.com/grid/#options.header) option, so a move
writes to it, and
[`grid.getOptions()`](https://api.highcharts.com/grid/typedoc/classes/Grid_Core_Grid.default.html#getoptions)
returns the order the end user left the grid in. A grid that has no `header` of
its own gets one from the columns it renders, the first time a column is moved.

A column inside a
[header group](https://www.highcharts.com/docs/grid/columns/grouping) moves
within that group only.

Columns can also be moved from the API, which is what a custom control or drag
interaction would use:

```js
grid.columnMoving.moveColumn('price', 0);
```

The position is the one the column takes among the header entries it shares its
group with, and the move is rejected when a column that cannot be moved would
have to change position.
