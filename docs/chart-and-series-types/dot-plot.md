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

By default the number of dots in a row follows from the column width and the axis scale: it is the number that leaves the dots as large as they can be while still fitting the column. The [slotsPerBar](https://api.highcharts.com/highcharts/plotOptions.dotplot.slotsPerBar) option sets an upper bound on that number. Fewer slots are used when the given number would make the dots narrower than they are tall.

_The demo below sets three dots per row._
<iframe width="100%" height="600" src="https://www.highcharts.com/samples/embed/highcharts/plotoptions/dotplot-slotsperbar" allow="fullscreen"></iframe>

A column is drawn as whole rows. When a value is not a multiple of the number of dots per row, the top row is only partly filled but still occupies a full row, so the top of the column reaches above the value of the point — by less than the height of one dot.

Spacing
-------

[itemPadding](https://api.highcharts.com/highcharts/plotOptions.dotplot.itemPadding) sets the gap between the dots, given relative to the size of a dot, where the size of the dot is 1. The default of `0.1` leaves a tenth of the dot size as padding on each side. The padding is taken out of the dot, not added around it, so the grid of dots keeps its position.

Symbols
-------

The dots are drawn with the symbol given in [marker.symbol](https://api.highcharts.com/highcharts/plotOptions.dotplot.marker.symbol), `circle` by default. The `rect` symbol fills the full width of its slot, which gives the columns the look of an equalizer, while the other symbols are drawn as squares centered in the slot. The legend follows the symbol, so the series is recognizable by its shape.

Stacking
--------

Stacked series share one grid of dots. The dots of a series continue above the dots of the series below instead of starting a grid of their own, so a column reads as one count split into parts rather than as separate blocks.

Since the size of the dots is derived from the column width and the axis scale, both of which the whole stack shares, every series in the stack gets the same dot size without configuration.

Styled mode
-----------

In [styled mode](https://www.highcharts.com/docs/chart-design-and-style/style-by-css) the dots take their fill and stroke from CSS. The class names, `.highcharts-point` and the series color classes among them, sit on the point group, and the dots inside it inherit the fill and stroke given to that group.

<iframe width="100%" height="600" src="https://www.highcharts.com/samples/embed/highcharts/css/dotplot" allow="fullscreen"></iframe>

API options
-----------

For the full set of available options, see the [API](https://api.highcharts.com/highcharts/plotOptions.dotplot).
