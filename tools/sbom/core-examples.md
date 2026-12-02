# Published Core example evidence

The Core 13.1.1 ZIP report records inline script hashes, syntax failures, and optional runtime references from example HTML and shipped stylesheets. The scanner uses static HTML, CSS and JavaScript parsers. URL evidence records the declaration, the local member digest when it resolves within the ZIP, and the source expression for inline JavaScript. Expressions that require evaluation remain dynamic. External addresses carry URL identity only.

The clock example adapts `easeOutBounce`. The shipped code uses sequential branches in place of the upstream `else if` chain. In both versions, the ordered comparison and return expression trees match after removing source offsets and literal formatting. The report pins the whole shipped HTML file and records the digest of the adapted assignment. The upstream source carries the easing.js MIT notice, with the original easing equations covered by the Robert Penner BSD notice. [Pinned easing.js source](https://github.com/danro/easing-js/blob/4f5e7edbde7f7200a1baf08e357377896c0d207e/easing.js) · [Original BSD notice](https://github.com/danro/easing-js/blob/4f5e7edbde7f7200a1baf08e357377896c0d207e/LICENSE)

## Verify from the official ZIP

Generate a Core 13.1.1 report and read `products.core.artifacts` in its `index.json`. The ZIP artifact includes `exampleEvidence`. Its page hashes and stylesheet hashes refer to the indexed ZIP members. Inline script offsets refer to parsed script text. [Official Core ZIP](https://code.highcharts.com/zips/Highcharts-13.1.1.zip)

```sh
node tools/sbom/published.mjs --product core --version 13.1.1 --output core-13.1.1-report
unzip -p Highcharts-13.1.1.zip examples/gauge-clock/index.html | sed -n '280,295p'
git show 81b13135ebaf3a2bedc9383b7f4aa84bde77eda6:tools/gulptasks/dist-examples.js | sed -n '111,120p'
```

The Area inverted, Column placement and Gauge examples have unterminated inline strings. In each shipped HTML file, a closing script tag follows the opening quote of `valuePrefix`. The release source uses a dollar currency prefix. The release assembler passes generated JavaScript as a string replacement to `String.replace`, which interprets `$'` as the text following the placeholder. Reproduce the substitution with `'<script>@demo.js@</script>'.replace('@demo.js@', "valuePrefix: '$'")`. [Release example assembler](https://github.com/highcharts/highcharts/blob/81b13135ebaf3a2bedc9383b7f4aa84bde77eda6/tools/gulptasks/dist-examples.js#L111-L120)
