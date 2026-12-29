---
description: >-
  Show counts as columns of dots, where one dot stands for one unit, with
  examples of stacked series and custom symbols. Learn how the dot size and
  the number of dots per row follow the axis scale.
---

Dot plot
===

A dot plot draws the value of each point as a column of dots, where one dot stands for one unit. A value of ten is ten dots, so the quantity can be counted instead of measured against the axis.

The dots are laid out on the X and Y axes. This is what separates the dot plot from the [item chart](https://www.highcharts.com/docs/chart-and-series-types/item-chart), where the items are laid out sequentially in a rectangular or circular pattern, without axes.

Dot plots suit low counts, where the dots stay large enough to be told apart. For large values the dots get too small to count, and a [column chart](https://www.highcharts.com/docs/chart-and-series-types/column-chart) shows the same data more directly.

Getting started
---------------

The dot plot requires the `dotplot.js` module.

```html
<script src="https://code.highcharts.com/highcharts.js"></script>
<script src="https://code.highcharts.com/modules/dotplot.js"></script>
```

_The demo below shows monthly hires and departures, where every dot is one person._
<iframe width="100%" height="600" src="https://www.highcharts.com/samples/embed/highcharts/demo/dotplot" allow="fullscreen"></iframe>

Dots per row
------------

The dots fill a column row by row. Since one dot is one unit, a row of dots is as tall as the number of units it holds, which is what makes the dots end where the axis says the point ends.

By default the number of dots in a row follows from the column width and the axis scale: it is the number that leaves the dots as large as they can be while still fitting the column. The [slotsPerColumn](https://api.highcharts.com/highcharts/plotOptions.dotplot.slotsPerColumn) option sets an upper bound on that number. Fewer slots are used when the given number would make a row of dots wider than the column.

_The demo below lets you change the number of dots per row. Above a certain number the chart stops changing, which is the limit described next — the other sliders make room for more dots._
<iframe width="100%" height="600" src="https://www.highcharts.com/samples/embed/highcharts/plotoptions/dotplot-slotspercolumn" allow="fullscreen"></iframe>

### The number of dots per row has a limit

The series works out how many dots can share a row and never draws more than that, so a `slotsPerColumn` larger than the limit is reduced to the number that fits. This is deliberate rather than an error: without it the dots would spill out of their column and over the neighbouring categories.

The limit follows from two things, the width of the column and the scale of the axis. A row of four dots takes the place of four units, so it is four units tall. Every dot is placed in a square slot, which makes each slot four units wide as well, and four of them side by side therefore need sixteen units of width. Three dots need nine, so the room runs out quickly.

Two settings change how much room there is.

The first is the padding around the column. A column uses only part of its category by default, so setting [groupPadding](https://api.highcharts.com/highcharts/plotOptions.dotplot.groupPadding) to `0`, and `pointPadding` with it, hands that space to the dots and usually allows one or two more per row.

The second is the range of the axis. A unit is the plot height divided by the axis range, so raising [yAxis.max](https://api.highcharts.com/highcharts/yAxis.max) above the data makes every unit shorter, the dots smaller, and more of them fit across the column. The cost is empty space above the columns, since the axis then reaches past the largest value. Past what those two allow, the limit holds.

```js
yAxis: {
    max: 70
},
plotOptions: {
    dotplot: {
        slotsPerColumn: 4,
        groupPadding: 0
    }
}
```

The top of a column is drawn as a whole row. When the count is not a multiple of the number of dots per row, the top row is only partly filled but still occupies a full row, so the top of the column reaches above the value of the point by less than the height of one dot.

Symbols and spacing
-------------------

Every dot occupies a square slot and the `rect` symbol fills that slot completely. The symbol comes from [marker.symbol](https://api.highcharts.com/highcharts/plotOptions.dotplot.marker.symbol), `circle` by default, and the legend follows it.

[itemPadding](https://api.highcharts.com/highcharts/plotOptions.dotplot.itemPadding) sets the gap between the dots, relative to the size of a dot. The padding is taken out of the dot, not added around it, so the dots keep their place in the slot.

Stacking
--------

Stacked series share the slots of their column. The dots of a column run on in a single sequence: a series picks up in the slot right after the last dot of the series below it, filling the rest of that row before moving up. A column therefore reads as one count split into parts, with no gap where one series ends and the next begins.

Because the slots belong to the column rather than to a series, [slotsPerColumn](https://api.highcharts.com/highcharts/plotOptions.dotplot.slotsPerColumn) is read from the first series of the stack and applies to all of them. A series that asks for a different number of slots is overruled, since dots of different sizes could not share a row.

The size of the dots follows from the column width, the axis scale and that shared slot count, so every series in the stack gets the same dot size without configuration.

Stacking applies in the `normal` mode. `percent` stacking is left out on purpose: the whole point of the dot plot series is that every dot is one unit you can count by eye. For percentages, a stacked [column](https://api.highcharts.com/highcharts/plotOptions.column) or [bar](https://api.highcharts.com/highcharts/plotOptions.bar) chart, or a [pie](https://api.highcharts.com/highcharts/plotOptions.pie), tells that story better.

Styled mode
-----------

In [styled mode](https://www.highcharts.com/docs/chart-design-and-style/style-by-css) the dots take their fill and stroke from CSS. The class names, `.highcharts-point` and the series color classes among them, sit on the point group, and the dots inside it inherit the fill and stroke given to that group.

<iframe width="100%" height="600" src="https://www.highcharts.com/samples/embed/highcharts/css/dotplot" allow="fullscreen"></iframe>

API options
-----------

For the full set of available options, see the [API](https://api.highcharts.com/highcharts/plotOptions.dotplot).
