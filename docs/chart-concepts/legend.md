---
description: >-
  Learn how a chart legend identifies each series by its name and symbol, and
  how readers can use the legend to enable or disable individual series.
---

Legend
======

The legend displays the series in a chart with a predefined symbol and the name of the series. Series can be disabled and enabled from the legend.

![legend.png](legend.png)

Aligning the legend to the plot area
------------------------------------

By default, the legend is aligned within the chart area inside the spacing, set by [legend.align](https://api.highcharts.com/highcharts/legend.align) and [legend.verticalAlign](https://api.highcharts.com/highcharts/legend.verticalAlign). Setting [legend.relativeTo](https://api.highcharts.com/highcharts/legend.relativeTo) to `plotBox` aligns it to the plot area instead, so it lines up with the plot area without a guessed pixel offset in `x` or `y`.

How the option applies depends on whether the legend is floating:

- A floating legend is aligned to the plot area both horizontally and vertically.
- A non-floating legend reserves space on one side of the chart, and is aligned to the plot area only along that side. Above or below the plot area, it is aligned horizontally, for example centered under the plot area instead of under the whole chart. To the left or right of the plot area, it is aligned vertically, so `verticalAlign: 'top'` puts it level with the top of the plot area, below the title and subtitle. In the other direction, it stays in the space it reserves next to the plot area. If the legend is wider or taller than the plot area, it is aligned to `spacingBox` in that direction instead, so that it stays inside the chart.

When the legend is in a corner, its layout decides the side: a horizontal legend sits above or below the plot area, and a vertical legend sits beside it. The option does not apply to the `proximate` layout, which is always placed next to the series.

<iframe style="width: 100%; height: 450px; border: none;" src="https://www.highcharts.com/samples/embed/highcharts/legend/relativeto" allow="fullscreen"></iframe>

For more information see the [API reference](https://api.highcharts.com/highcharts/legend) for legend options.