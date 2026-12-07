---
description: >-
  Set up WebGL rendering for large datasets with the Boost module. Learn how
  to configure data and activation thresholds, understand feature limitations,
  and measure rendering performance with built-in timing probes.
---

Boost module
============

The Boost module is a stripped down renderer and a set of data handling modifications for Highcharts. It bypasses some of the standard Highcharts features, applies some trade-offs and focuses on handling and rendering as many data points as possible as quickly as possible. It renders the data using WebGL on a canvas inside the chart's SVG structure.

This document will guide you through your first steps with the Highcharts Boost module.

Including the Boost module in your project
------------------------------------------

The Boost module is a "renderer-in-a-module". Including [modules/boost.js](https://code.highcharts.com/modules/boost.js) will, by default, activate boost once the number of points or series exceed either of the [boost thresholds](#series-boosting-versus-chart-boosting) for all series that support it (line, column, bar, treemap, heatmap, scatter, bubble, area, areaspline, arearange, columnrange).

If needed, boost can be disabled on a chart-by-chart basis by setting [`boost.enabled`](https://api.highcharts.com/highcharts/boost.enabled) to `false` in the chart configuration.

**Note**: The Boost module should be included last. This is because it overrides both standard Highcharts functionality, and functionality in certain modules (namely treemap, heatmap, bubble, and scatter).

### With ES modules
```js
import Highcharts from 'highcharts';
import HighchartsBoost from 'highcharts/modules/boost';
typeof HighchartsBoost === 'function' && HighchartsBoost(Highcharts);
```

For Highcharts from [version 12](https://www.highcharts.com/docs/getting-started/version-12), the import can be simplified to:
```js
import Highcharts from 'highcharts';
import 'highcharts/modules/boost';
```

Configuration Options
---------------------

The main boost configuration is set in the `boost` property in the chart options. See [the API](https://api.highcharts.com/highcharts/boost) for the detailed description of available options.

```js
{
    dataTable: {
        columns: {
            x: new Uint8Array([0, 1, 3, 4]),
            y: new Uint8Array([6, 4, 7, 3])
        }
    },
    boost: {
        useGPUTranslations: true,
        // Chart-level boost when there are more than 5 series in the chart
        seriesThreshold: 5,
        // Points processed per frame when building the k-d tree.
        // Must be > 0; otherwise it falls back to the default (3000).
        chunkSize: 3000
    },

    title: {
        text: 'Highcharts Boost'
    },

    series: [{
        // Boost when there is more than 1 point in the series
        boostThreshold: 1
    }]
};
```

_Configuration for a boosted line chart._

Configuration Data Options
--------------------------
We recommend configuring data in a
[DataTable](https://api.highcharts.com/highcharts/dataTable) with typed arrays
as columns. This performs up to 20% faster than `series.data` options in a chart
with 500k data points.

Should you choose to use `series.data` instead, [turbo mode](https://api.highcharts.com/highcharts/plotOptions.series.turboThreshold) is always turned on. That means all data points should be configured as an array of numbers (e.g. `[1, 2, 3]`) or a two dimensional array of numbers (e.g. `[ [1, 2], [2, 3], [3, 4] ]`).

Note that when `dataGrouping` is enabled (default in `stockChart`), boost mode will not kick in.

Series boosting versus chart boosting
-------------------------------------

There are two different ways of boosting charts - on a series-by-series level ([`series.boostThreshold`](https://api.highcharts.com/highcharts/plotOptions.series.boostThreshold)), and on the chart as a whole ([`boost.seriesThreshold`](https://api.highcharts.com/highcharts/boost.seriesThreshold)).

The former works well in most cases, whereas the latter is meant for charts with large amounts of series (such as monitoring server clusters).

When boosting on the chart level, all boostable series are rendered to the same canvas element, whereas on the series boosting level, each series have their own, final, render target. As such, combination charts that combine both boostable and non-boostable series types should always be boosted on the series-level so that the draw order is as expected.

The two different modes each has their own threshold value. For chart-level boosting, the threshold is the number of series that must be present in the chart for the boost to “kick in” (50 by default). For series-level boosting, the threshold is the number of points in the series that must be present for that particular series to enter boost mode (5,000 by default).

Caveats
-------

The Boost module contains a WebGL renderer that replaces parts of the SVG renderer. Additionally, it bypasses and simplifies some of the resource-hungry aspects of handling big data. As such, certain features are not available for boosted charts. Most of these features deal with interactivity, such as animation support. But there are a few that relate to visuals as well.

* The largest caveat is that rectangles for column and bar charts are always drawn as a single 1 pixel wide line. This will likely not be the desired outcome when zoomed in to the level where each column/bar is visible as an individual entity. Thus, column and bar charts are more suited to series-level boosting.
* The area of area and areaspline series are drawn as 1px columns. This works well with the intended way of using the Boost module, which is that it kicks in when the number of data points crosses the `boostThreshold`. But if the boost threshold is set too low, an area and areaspline charts will look like a column chart. This is a limitation that we are considering fixing. In addition to this, the _line_ itself is not rendered in area and areaspline series.
* Marker shapes, apart from circles, are not supported.
* Dash style for lines is not supported.
* Stacking, and negative colors are not supported.
* Line width is supported, but handled globally. The `lineWidth` setting applies to all boosted line series and individual per-series values are not respected. For consistent behavior, it is recommended to set the width via `plotOptions.line.lineWidth` rather than per series. When a boosted line series shares its rendering target with a boosted non-line series (chart-level boosting mixed with e.g. `area` or `scatter`), the line width is limited to 1px to avoid degrading the other series.
* [`stickyTracking`](https://api.highcharts.com/highcharts/plotOptions.series.stickyTracking) is forced.

The intended way of using the module, is to set thresholds in such a way that the SVG-renderer “takes over” rendering when zooming in. This approach gives the expected interactivity when the points are less dense, coupled with high performance when the point density is high.

When mixing boosted and non-boosted series, setting [`stickyTracking`](https://api.highcharts.com/highcharts/plotOptions.series.stickyTracking) to `false` might cause the canvas to block interactions with underlying non-boosted series.

Optimizing tips
---------------

* Set the extremes ([min](https://api.highcharts.com/highcharts/xAxis.min) and [max](https://api.highcharts.com/highcharts/xAxis.max)) explicitly on the `xAxis` and `yAxis` in order for Highcharts to avoid computing the extremes. In a scatter chart with 1M points, this may reduce the rendering time by ~10%.
* If the value increments on both the X and Y axis aren't small, consider setting [`useGPUTranslations`](https://api.highcharts.com/highcharts/boost.useGPUTranslations) to true. If you do this and the increments are small (e.g. datetime axis with small time increments) it may cause rendering issues due to floating point rounding errors, so this should be considered case by case.
* Tune [`chunkSize`](https://api.highcharts.com/highcharts/boost.chunkSize) to balance UI responsiveness against k-d tree build time in boost mode. The value must be greater than `0`; values less than or equal to `0` fall back to the default (`3000`).
* In a web page with many chart instances, the chart creation itself can affect performance. In that case, it is a good idea to lazy render the charts, so that we don't spend browser resources on charts that are outside the viewport. See the [lazy-render](https://highcharts.com/samples/highcharts/boost/lazy-render) plugin for an example. This is not part of the Boost module per se, but it works nice in combination with boost.


Getting timing information
--------------------------

The Boost module has built-in timing measurements for seeing how different aspects of the boost renderer perform. `console.time` and `console.endTime` are used to probe execution time. The result is outputted in the developer console.

There are five different probes that can be activated:

*   WebGL initialization ([`timeSetup`](https://api.highcharts.com/highcharts/boost.debug.timeSetup))
*   Series processing ([`timeSeriesProcessing`](https://api.highcharts.com/highcharts/boost.debug.timeSeriesProcessing))
*   K-d tree processing ([`timeKDTree`](https://api.highcharts.com/highcharts/boost.debug.timeKDTree))
*   Buffer copy ([`timeBufferCopy`](https://api.highcharts.com/highcharts/boost.debug.timeBufferCopy))
*   Rendering ([`timeRendering`](https://api.highcharts.com/highcharts/boost.debug.timeRendering))

All of the above settings are booleans set in the [`boost.debug`](https://api.highcharts.com/highcharts/boost.debug).

Note that the K-d tree is build async, which means that it will not lock up the UI thread in the browser while in progress. It also happens after the chart is rendered. Because of this, there is a small delay after the chart is rendered before the hover tooltips are activated.

Samples
-------

*   [Area chart](https://highcharts.com/samples/highcharts/boost/area) – 500,000 points
*   [Stacked area chart](https://highcharts.com/samples/highcharts/boost/area-stacked) – 50,000 points
*   [Area range chart](https://highcharts.com/samples/highcharts/boost/arearange) – 500,000 points
*   [Bubble chart](https://highcharts.com/samples/highcharts/boost/bubble) - 50,000 points
*   [Column chart](https://highcharts.com/samples/highcharts/boost/column) – 500,000 points
*   [Heatmap](https://highcharts.com/samples/highcharts/boost/heatmap)
*   [Line chart](https://highcharts.com/samples/highcharts/boost/line) – 500,000 points
*   [Series-heavy line chart](https://highcharts.com/samples/highcharts/boost/line-series-heavy) - 600 series, 600,000 points
*   [Series-heavy stock chart](https://highcharts.com/samples/highcharts/boost/line-series-heavy-stock) \- 600 series, 72,000 points
*   [Dynamic series-heavy stock chart](https://highcharts.com/samples/highcharts/boost/line-series-heavy-dynamic) - 600 series, 12,000 initial points; adds 1 point to all series every second
*   [Scatter chart](https://highcharts.com/samples/highcharts/boost/scatter) – 1,000,000 points
*   [Treemap](https://highcharts.com/samples/highcharts/boost/treemap)
