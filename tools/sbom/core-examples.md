# Published Core example evidence

The Core 13.1.1 ZIP report records inline script hashes, syntax failures, and optional runtime references from example HTML and shipped stylesheets. The npm report scans the stylesheets in the tarball. URL evidence records the declaration, the digest of the resolved member in the same archive, and the source expression for inline JavaScript. Expressions that require evaluation remain dynamic. The reader records the URL for an external resource and identifies the package when independently verified source evidence supports it.

CycloneDX links each local reference from its HTML page or stylesheet to the physical member. For example, a page linking a theme has an edge to the theme stylesheet, which has its own edge to the base stylesheet. Page and stylesheet properties retain optional runtime references, missing targets, and parse errors. External URLs appear as references on the caller. The scanner recognizes literal CSS `@import` and `url()` tokens and selected inline JavaScript expressions. CSS escapes, import maps, and runtime evaluation require separate analysis.

Core 13.1.1 page hashes also bind nine external URLs from reviewed inline flows. The violin and large treemap examples use literal dataset inputs. The internationalization example offers four shipped locale choices and still reads the selector at runtime. The meteogram and live-data examples have default URLs and retain their hash and input overrides. The weather icon and timeline photo paths preserve their known URL templates and runtime-selected filenames. These declarations establish caller intent. External responses require deployment evidence.

The seven npm stylesheets contain three local imports of `css/highcharts.css`. Dark Unica, Grid Light, and Sand Signika respectively reference the Google Fonts stylesheets for Unica One, Dosis, and Signika. Sand Signika also references the Highcharts sample sand image URL.

The clock example adapts `easeOutBounce`. The shipped code uses sequential branches in place of the upstream `else if` chain. In both versions, the ordered comparison and return expression trees match after removing source offsets and literal formatting. The report pins the whole shipped HTML file and records the digest of the adapted assignment. The upstream source carries the easing.js MIT notice, with the original easing equations covered by the Robert Penner BSD notice. [Pinned easing.js source](https://github.com/danro/easing-js/blob/4f5e7edbde7f7200a1baf08e357377896c0d207e/easing.js) · [Original BSD notice](https://github.com/danro/easing-js/blob/4f5e7edbde7f7200a1baf08e357377896c0d207e/LICENSE)

The regression example loads Math.js 14.5.2 and calls its browser matrix functions. Its verified HTML digest, exact script URL, and SHA-512 subresource integrity bind an optional edge to `pkg:npm/mathjs@14.5.2`. The CDN script matches `lib/browser/math.js` in the integrity-verified npm tarball byte for byte, with SHA-256 `34ad0035836e0ee1cf5afebd0682e1719366fd4b44ffe4379ce015dd090514d6`. The dependency is external to the ZIP and is referenced by the example page. The archive index continues to list the physical files in the ZIP. [CDN browser build](https://cdnjs.com/libraries/mathjs/14.5.2) · [npm release manifest](https://registry.npmjs.org/mathjs/14.5.2)

The verified example HTML also selects these optional external versions by URL. The table records URL-selected identity. Math.js is the separate SRI-bound case.

| Declared version | Shipped examples | Verified package source |
| --- | --- | --- |
| `@highcharts/controls@0.8.0` | Contour mountain | The integrity-verified npm package declares `js/controls.js` as its main. jsDelivr's root URL identifies that input and currently serves a generated minified build. [npm release manifest](https://registry.npmjs.org/@highcharts%2Fcontrols/0.8.0) · [CDN package main](https://cdn.jsdelivr.net/npm/@highcharts/controls@0.8.0/js/controls.js) |
| Font Awesome 4.3.0 | Area race, Bar race, Donut race, Line race | The fetched CDN CSS matched the [pinned author CSS](https://github.com/FortAwesome/Font-Awesome/blob/41b9ed01103e6820c3cb043ba7ddab30ecd3f4c0/css/font-awesome.min.css) byte for byte. |
| Font Awesome 4.0.3 | Combo meteogram | The fetched CDN CSS matched the [pinned author CSS](https://github.com/FortAwesome/Font-Awesome/blob/0373b63c16d7aa31b6715c3f81a98a2ffb9f40a6/css/font-awesome.css) byte for byte. |
| Font Awesome 3.2.1 | HTML legend | The fetched CDN CSS matched the [pinned author CSS](https://github.com/FortAwesome/Font-Awesome/blob/b1a8ad47303509e70e56079396fad2afadfd96d5/css/font-awesome.css) byte for byte. The npm stylesheet has different attribution text. |

The browser retrieves these four URL-selected packages at runtime without an SRI constraint in the example. Source hashes identify the reference inputs used to establish identity. The graph records each caller and package. The archive assembly covers the shipped files.

## Verify from the official ZIP

Generate a Core 13.1.1 report and read `products.core.artifacts` in its `index.json`. The ZIP artifact contains `exampleEvidence` and the npm artifact contains `stylesheetEvidence`. Their hashes refer to indexed members of the corresponding archive. Inline script offsets refer to parsed script text. [Official Core ZIP](https://code.highcharts.com/zips/Highcharts-13.1.1.zip)

```sh
node tools/sbom/published.mjs --product core --version 13.1.1 --output core-13.1.1-report
unzip -p Highcharts-13.1.1.zip examples/gauge-clock/index.html | sed -n '280,295p'
unzip -p Highcharts-13.1.1.zip examples/combo-regression/index.html | sed -n '94,102p'
git show 81b13135ebaf3a2bedc9383b7f4aa84bde77eda6:tools/gulptasks/dist-examples.js | sed -n '111,120p'
```

The Area inverted, Column placement and Gauge examples have unterminated inline strings. In each shipped HTML file, a closing script tag follows the opening quote of `valuePrefix`. The release source uses a dollar currency prefix. The release assembler passes generated JavaScript as a string replacement to `String.replace`, which interprets `$'` as the text following the placeholder. Reproduce the substitution with `'<script>@demo.js@</script>'.replace('@demo.js@', "valuePrefix: '$'")`. [Release example assembler](https://github.com/highcharts/highcharts/blob/81b13135ebaf3a2bedc9383b7f4aa84bde77eda6/tools/gulptasks/dist-examples.js#L111-L120)
