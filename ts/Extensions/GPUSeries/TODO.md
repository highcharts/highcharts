# GPU series module - open work

Scope of the current proof of concept: the `gpuline` series type on a
plain or ordinal axis, straight or stepped, solid or dashed, drawn at any
width as a ribbon with miter and bevel joins, or as a one pixel hairline
under `hairline`, with optional markers of any built-in symbol and
data labels. Axes may be reversed and the chart inverted. `gpuarea` and
`gpucolumn` are the next types.

## How data reaches the device

Three rules, with no flag to choose between them:

- An f32 column is copied as it stands. There is no walk over the rows
  and the block origins stay zero: a column that is already f32 has no
  precision left for an origin to protect.
- A wider column is converted here, one pass over the rows, into f32
  offsets from the origin of each block of 1024.
- Rows appended to a column already resident send only the tail.

The first rule hides a second job the origins do, and reading it
without that job in mind is what put the f32 path 21 px beside its own
axis. Protecting the values in the column is one thing; what the
origins also do is keep `origin - axisMin` small, and that subtraction
happens on every redraw whatever the column holds. Zero origins mean
the whole of the axis minimum is taken off on the device, and past
2^23 an f32 carries no fraction at all, so a dragged minimum of
9126043.37 arrives as 9126043.

So the origins carry their distance from the minimum rounded to a
value an f32 holds exactly, and `originFrac` in the uniform carries
what is left. The sum in the shader then cancels two exact values,
which no reassociation can spoil, and the small remainder comes off
after. Removing that as redundant for f32 would bring the drift back.

There was a fourth: a compute pass that converted a double column on
the device. It is gone, along with its shader, its readback and the
asynchronous extremes that depended on it. It reassembled a double
from two halves and drifted - the largest offset came back as
61 439 392 where the walk gives 61 380 000, an error of 59 392 ms,
which put the marks 2.1 px beside the axis once zoomed in. Why is
still open: `splitPair` reproduced the shader arithmetic exactly in
isolation, so matching the two sides was not what was wrong. It is in
the history at commit 9290cc41f9, and worth retrying only with the
reassembly itself understood.

Reporting the extremes asynchronously went with it, and the
measurement below is why it has not been rebuilt: the block index
answers in 0.055 ms over ten million rows, so there is nothing left
for a frame of latency to buy.

Measured against the same data drawn as an SVG line series, zoomed in
over six minutes of a datetime axis at one reading a minute, the marks
now land where the axis puts them at both pixel ratios: seven markers,
each centre within half a pixel of `toPixels`.

## Options that silently render differently

These are drawn without the option rather than reported. Each needs
either support or a place on one of the two lists below.

- `Series.markerAttribs` snaps a marker's x through `crisp`, which this
  path does not, so a marker can sit half a pixel from the SVG one. The
  width of its outline matches: measured 4.00, 8.01 and 16.01 against
  3.99, 7.99 and 15.99 across a cut.
- Where a marker outline meets its fill sits under a pixel from the SVG
  edge on a cornered symbol, measured at 0.37 px on a diamond. The area
  the symbol covers as a whole matches: 1595 against 1596 there, and
  within 0.4% on every built-in symbol at stroke widths 0 and 6.

## Options the series does not carry

The series has no SVG renderer behind it, so an option it cannot draw has
no meaning on it. These are dropped from `GPULineSeriesOptions` and from
`@exclude` in `GPULineSeriesDefaults`, so they are absent from both the
type and the API reference rather than guarded at runtime.

- `boostThreshold` - there is no threshold; the type is always the GPU.
- `clip` - the graph inherits the series group clip, but a marker is
  drawn whole or not at all by its own coordinate.
- `stacking` and `cumulative`
- `dataGrouping`
- `linecap` - the SVG graph carries `stroke-linecap: round`, this one
  leaves its ends butt.
- `zoneAxis` - zones are read off the y axis.
- Every way of supplying data other than `dataTable`: `data`, `keys`,
  `turboThreshold`, `pointStart`, `pointInterval`, `pointIntervalUnit`
  and `relativeXValue`. The series reads typed-array columns; the array
  forms reach them only through a per-point walk in the core, measured
  at 27 ms of a 102 ms first render at a million points.

## Narrower than the line series

Documented in the option doclets rather than checked in code. Nothing
rejects these at runtime; the roadmap is to widen them until the list is
empty.

- Zones carrying more than a color: a `fillColor` or a `dashStyle` of
  their own, and styled mode, where the color lives in a class. Any
  number of y zones is drawn.
- Markers drawn from an image, which `symbol: 'url(...)'` asks for.
- A `dashStyle` of more than eight runs, or of an odd number of them,
  which repeats with on and off swapped. Every style the core names is
  six or fewer and even, so this guards hand-written patterns.
- Logarithmic axes.
- An ordinal axis shared with another series, or one whose table of
  positions is shorter than the rows in view, which means duplicate x.
  A series that fills the table alone is drawn on the GPU: its row
  index is its position in the table, so `slope * index + offset`
  replaces the value. `connectNulls` is rejected there too, since it
  compacts the buffer and breaks the row-to-index match.
- Grouped data. Grouping replaces the table the core reads, while this
  path reads the raw columns; `extremes` would also index the raw column
  with a count taken from the grouped table.

## Unverified

- Data labels are kept for the rows in view, as SVG keeps them for its
  cropped points. Nothing bounds that set, so labels on a series zoomed
  fully out carry the point objects the module exists to avoid. SVG has
  the same ceiling, but it is worth knowing where it is.

- `hitAt` searches every point, while the core k-d tree is built from
  `series.points`, the cropped set. A point just outside the view can
  therefore win here and not there, though the distance bound keeps the
  difference to the plot edge.
- `series.update` and incremental data: the upload is skipped on column
  array identity, which may be too coarse.

## Accepted differences

- Coordinates reach the shader as an offset from the origin of their
  block of 1024 rows, which only helps while rows next to each other in
  the buffer are also close in value. Sorted x with even spacing and a
  y that moves slowly both qualify. A block straddling a long gap in x,
  or a scatter whose y jumps over a wide range, falls back to the
  precision of a plain float, which is what the module had before. The
  upload records the largest offset it wrote on each axis, so whether a
  given series is served well is a measurement rather than a guess.

- A corner is a miter while it stands less than a device pixel proud
  of the arc an SVG round join would draw there, and a bevel past that.
  The bevel is a chord of the same arc, so a sharp corner is cut flat
  where SVG fills it round - at the default width of two that is a
  pixel. What it cannot do is spike: the limit used to be the SVG
  default `stroke-miterlimit` of 4, which the graph never applies
  because it joins round, and a 30 degree corner then reached three
  half-widths past the arc.

- A gap left by nulls is about two pixels wider than the SVG one, since
  a NaN vertex discards every triangle that touches it. Measured on a run
  of ten nulls at four hundred points across a 660 pixel plot: 17 empty
  columns against 15.

- A series with more than one zone blends source-over rather than with
  `max`, because the latter mixes channels where two colors overlap and
  produced a color belonging to neither. Dense zoned data therefore
  carries the overlap of its own antialiased edges, measured at 8% above
  SVG on an unzoned series before the switch.

## Measured

- Against the two renderers it is meant to replace. A million rows, the
  same columns and chart size given to each, median of three on real
  hardware in a headed browser. `benchmark.spec.ts` reproduces it:

                     SVG       boost     gpuline
      doubles
        first render  1507 ms    337 ms     74 ms
        zoom           770 ms    237 ms     17 ms
        one point     1384 ms    303 ms     13 ms
      floats
        first render  1517 ms    325 ms     56 ms
        zoom           765 ms    237 ms     14 ms
        one point     1393 ms    304 ms     12 ms

  SVG and boost vary by about 15% between runs, and so does the first
  render here: the same build measured 74 ms one day and 93 another.
  Zoom and the appended point do not move. Read a change in the load
  row against what SVG and boost did in the same run before believing
  it; carrying `originFrac` through the vertex shader cost nothing
  measurable when checked that way, back to back on one machine.

  Adding a point costs SVG and boost a full redraw, which is why their
  update rows read like their load rows. Only this series tells the two
  apart, and that is the chunked upload rather than the shader.

  The f32 rows are the path that copies columns to the card untouched,
  the f64 rows the one that converts them, which is the whole of the
  difference in first render: 74 ms against 56 ms.

  Each renderer is made to prove it drew before its timings are kept:
  33.8 MB of path data for SVG, `boosted` for boost, a count of a
  million rows on the card here. A renderer that silently failed would
  otherwise report the best numbers on the page.

- Appending rows sends only the tail. `afterSetRows` reports the row a
  change starts at, and the buffer carries a block of headroom, so a
  feed does not rebuild per point: 15 ms down to 5 ms for one row added
  to half a million. The remainder is the core's own redraw, not the
  upload.

  It falls back to a full rebuild where the chunk would open a new
  block, since that block has no origin yet.

  What is left is in front of the series, not in it. Growing a
  typed-array column reallocates it and copies every row, and
  `addPoint` triggers that once per point and for both columns. A
  streamed tick of ten points on half a million rows takes 17.5 ms, of
  which 13 ms is the table; the upload it replaced is a 40-byte write.

  The cost is per point, so a batch is where it shows. A thousand
  points added to half a million:

      addPoint in a loop                     861 ms
      last row written first, then the rest   18 ms
      wholly new columns, a full rebuild      36 ms

  The middle one reaches the final length in a single reallocation,
  which is only available as a trick because `Series.dataTable` is a
  `DataTableCore` and the batch `setRows` lives on the full `DataTable`.
  A core table that grew in blocks, or a batch append on it, would make
  that the ordinary path; nothing in this module can.

- Small data spread over many charts is where boost turns around. Two
  hundred charts of five thousand points, the same columns to each, on
  real hardware:

                     SVG       boost     gpuline
      built         1837 ms   2582 ms     602 ms
      on screen     1844 ms   2707 ms     627 ms
      all redrawn   1313 ms    877 ms      65 ms

  Boost costs more than plain SVG here: its per-chart setup outweighs
  what it saves on five thousand points. This series shares one device
  and one pipeline cache across the page, so only the canvas is per
  chart, and a second build of the same page takes 481 ms.

  Two hundred WebGPU canvases hold a million points between them and
  survive being torn down and rebuilt.

  The measurement was audited rather than trusted: at the instant the
  clock stops, before any frame is composited, all two hundred charts
  report drawn, and for this series that means the full five thousand
  rows on the card. Each renderer leaves a different mark, so none can
  pass for another - two hundred canvases here, two hundred `<image>`
  elements for boost, which blits one shared WebGL canvas into the SVG,
  and two hundred graph paths for SVG. What is not covered is the card
  itself: the clock stops when the main thread is free, and the frame
  that follows is what `on screen` adds.

- Extremes come from the block index, not a scan, and that is what made
  the asynchronous reporting unnecessary rather than merely absent.
  Average of twenty calls, real hardware:

      1e6 rows   0.035 ms from 977 blocks    1.74 ms scanning every row
      1e7 rows   0.055 ms from 9766 blocks   19.4 ms scanning every row

  A zoom costs 32.8 ms and 144 ms respectively, so at either size the
  extremes are already free and a readback a frame later would save
  nothing. What a device reduction would still remove is the one pass
  over the rows that builds the index: for an f32 column that is the
  only main-thread loop left, 1.74 ms once at a million rows and 19.4 ms
  at ten million.

- Copying an f32 column beats converting one. First render of a million
  points, median of three runs on real hardware:

      f32 columns, copied   60-77 ms
      wider columns, walked 83-96 ms

  An earlier reading had these the other way round. It was taken in
  headless Chrome without SwiftShader, where the device is lost moments
  after the first chart and every series silently stops using it.
  Anything measured that way says nothing about the GPU path;
  `--use-angle=swiftshader` or a headed browser is required.


- `hairline` cuts the vertex count to a quarter and the redraw by about
  an eighth: 19.3 ms against 16.7 ms over twenty zooms of a million
  points, matching on a software renderer and on a GPU. Its cost is in
  the doclet: one device pixel means 0.8 CSS px at a pixel ratio of 1.25
  and 0.33 at 3, where SVG holds one CSS pixel throughout.

## Cleanup

- `GPUSeries.compose` still wraps `Pointer.getHoverData`, which gathers a
  shared tooltip across series and so belongs to no single one. Every
  other branch is now a method on `GPULineSeries` or `GPULinePoint`.
