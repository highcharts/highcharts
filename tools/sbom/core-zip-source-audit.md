# PDF supplier source audit

This review covers the four UMD files in the published Highcharts Core 13.1.1
ZIP. The complete files match jsPDF 4.2.1 and svg2pdf.js 2.7.0 npm tarballs, with
registry integrity checked. The paired source and minified maps refer to the
same source paths. Every row has positive same-source generated spans. The
[jsPDF release lock](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/package-lock.json)
and [svg2pdf release lock](https://github.com/yWorks/svg2pdf.js/blob/886439cd56a4de05db4e92d2afc264e51b1d6a16/package-lock.json)
identify the dependency versions. The pinned source trees and notices identify
revisions for source copies and data.

## Evidence summary

| Supplier | Mapped npm sources per build | Supplier source paths per build |
| --- | ---: | ---: |
| jsPDF | 15 files from four npm tarballs with exact content | 46 paths. Forty embedded texts match the Git revision exactly. Two differ only in line endings. Four include the UMD-specific preprocessing differences listed below. |
| svg2pdf.js | 11 files from five npm tarballs with exact content | 56 paths. The map omits the source content for all 56. The pinned supplier Git tree contains each path. The RGBColor declaration also matches the TypeScript replay. |

The [replay procedure](core-zip-replay.md) verifies the seven jsPDF Babel
helpers, their 230 minified spans, and the svg2pdf RGBColor declaration. The
supplier source map places are evaluated per build. Source references and
copyright notices with insufficient evidence for a separate component remain
open below.

## Embedded source data

- Unicode bidi class data is the 2,048-value array in
  [bidiEngine.js lines 31–2080](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/libs/bidiEngine.js#L31-L2080).
  Taking the bidi field of [UnicodeData 8.0.0](https://www.unicode.org/Public/8.0.0/ucd/UnicodeData.txt)
  for the five ranges in the
  [generator comment](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/libs/bidiEngine.js#L13-L29)
  and replacing omitted values
  and `ON` with `N` reproduces every value. The maps show 11,546 source-build
  and 9,175 minified spans within that region. The
  [release notice](https://www.unicode.org/Public/8.0.0/ucd/ReadMe.txt)
  and [2015 Unicode license](https://spdx.org/licenses/Unicode-DFS-2015.html)
  establish the data provenance separately from the engine's MIT notice.
- Adobe-derived PDF Core 14 font metrics are stored in the
  [fontMetrics object](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/modules/standard_fonts_metrics.js#L228-L275).
  The source records the Adobe [AFM terms](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/modules/standard_fonts_metrics.js#L29-L42)
  beside the MIT plugin code. The 1,046 source-build and 267 minified mapped
  spans refer to that metrics object. The upstream package revision is
  unresolved.
- All 242 values under 76 base characters in the
  [Arabic substitution table](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/modules/arabic.js#L24-L101)
  agree with the isolated, final, initial and medial decomposition fields
  in [UnicodeData 8.0.0](https://www.unicode.org/Public/8.0.0/ucd/UnicodeData.txt).
  The source does not name a Unicode release or data notice. The component
  records the table and leaves the release and applicable data license
  unresolved. Its 4,653 source-build and 1,835 minified spans cover the
  substitution table. Other ligature and shaping code falls outside it.
- The 258 names in the jsPDF [PostScript glyph table](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/libs/ttffont.js#L1172-L1174)
  match Apple's [standard Macintosh glyph order](https://developer.apple.com/fonts/TrueType-Reference-Manual/RM06/Chap6post.html)
  and the literal in early PDFKit. The table has no generated spans and
  its entries `nonmarkingreturn` and `dcroat` are absent from both UMDs.

## Reviewed source adaptations

| Source and region | Upstream comparison | Positive spans, source / minified |
| --- | --- | ---: |
| jsPDF `jpeg_support.js` 34–53 | The [64lines C example](https://web.archive.org/web/20131016210645id_/http://www.64lines.com/jpeg-width-height) by Michael Petrov uses the same marker scan, offsets for width and height, and segment-length progression. The [2012 jsPDF plugin](https://github.com/parallax/jsPDF/blob/c58c24075aca355762d057e7237096eb96e1f605/jspdf.plugin.addimage.js) carries the attribution. The archive preserves the copyright notice. The reuse terms and copied revision are unresolved. | 697 / 312 |
| jsPDF `ttffont.js` 512–531 and 1467–1526 | `HeadTable.parse` and the `GlyfTable.glyphFor` and `encode` assignment bodies correspond to the MIT-licensed JavaScript in `js/font/tables/head.js` and `js/font/tables/glyf.js` from [PDFKit 0.2.0](https://registry.npmjs.org/pdfkit/-/pdfkit-0.2.0.tgz) and [0.3.0](https://registry.npmjs.org/pdfkit/-/pdfkit-0.3.0.tgz). Both integrity-verified comparison packages carry identical bytes for those two files. The adopted release remains unresolved. | 1,755 / 1,078 |
| `pako@2.1.0/dist/pako.esm.mjs` 1212–1234 | [pako port notice](https://github.com/nodeca/pako/blob/3c06216518c259b569a5168dee867e6dabbe5160/lib/zlib/README) names zlib 1.2.8 and distinguishes the Zlib license and JavaScript contributions under MIT. Its [JavaScript checksum](https://github.com/nodeca/pako/blob/3c06216518c259b569a5168dee867e6dabbe5160/lib/zlib/adler32.js) adapts the upstream [C code](https://github.com/madler/zlib/blob/50893291621658f355bc5b4d450a8d06a563053d/adler32.c). The mapped witness covers Adler-32. | 437 / 128 |
| `fflate@0.8.1/esm/browser.js` 428–443 and 457–485 | [fflate](https://github.com/101arrowz/fflate/blob/9febd5eba1351de9ac2a1713a916cdb696f891ee/src/index.ts#L431-L489) credits UZIP.js in the Huffman tree builder. Both the three-index queue merge and the code-length debt adjustment correspond to the historical [Photopea implementation](https://github.com/photopea/UZIP.js/blob/69774e0b63916dcd5f02de7ad381d02711fb4e28/UZIP.js#L510-L544), whose [MIT notice](https://github.com/photopea/UZIP.js/blob/69774e0b63916dcd5f02de7ad381d02711fb4e28/LICENSE) is preserved. The adopted revision remains unresolved. | 1,325 / 431 |
| `svgpath@2.5.0/lib/path_parse.js` 114–173 | The file credits Esprima in the digit scan, decimal and exponent branches. The distinctive leading-zero comment and sequence agree with [historical Esprima](https://github.com/ariya/esprima/blob/1e91147a297be06fab564e45378a015b32ec3f12/esprima.js#L839-L898), under [BSD-2-Clause](https://github.com/ariya/esprima/blob/1e91147a297be06fab564e45378a015b32ec3f12/LICENSE.BSD). The adopted release remains unresolved. | 1,330 / 147 |
| `svgpath@2.5.0/lib/path_parse.js` 185–207 | The file credits Raphaël in command grouping. The repeated moveto, Catmull–Rom and ordinary command branches agree with [historical Raphaël](https://github.com/DmitryBaranovskiy/raphael/blob/7ba1a8258be64fdb517bc78fde44ff0e6188ca05/raphael.js#L946-L982), under [MIT](https://github.com/DmitryBaranovskiy/raphael/blob/7ba1a8258be64fdb517bc78fde44ff0e6188ca05/raphael.js#L1-L19). The adopted release remains unresolved. | 527 / 63 |

The nested source audit checked the embedded module files, manifests and
distributed notices in the nine lock-pinned npm packages. The embedded
`font-family-papandreou` parser differs from integrity-verified
[`font-family@0.2.0`](https://registry.npmjs.org/font-family/-/font-family-0.2.0.tgz)
in its whitespace handling for unquoted family names. The report records
the parent package under CycloneDX pedigree. No separate origin notice was
identified in the embedded files of `fast-png`, `iobuffer`, `tslib`,
`cssesc` or `specificity`. The PNG and SVG arc specification references
describe formats and algorithms implemented in those modules.

## Remaining provenance gaps

- The [`putImage` comment and body](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/modules/addimage.js#L200-L319)
  declare an image writer port from `pdf.js`. The [2012 jsPDF plugin](https://github.com/parallax/jsPDF/blob/c58c24075aca355762d057e7237096eb96e1f605/jspdf.plugin.addimage.js)
  carries the same attribution. The function has 3,258 source-build and 1,645
  minified spans. An upstream repository, revision and applicable license
  for this writer are unresolved. Mozilla's contemporaneous [PDF.js
  announcement](https://andreasgal.com/2011/06/15/pdf-js/) describes its reader
  and supplies no match for this PDF image stream writer.
- The [jsPDF auto-print plugin](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/modules/autoprint.js)
  cites a [PDF.js compatibility commit](https://github.com/Rob--W/pdf.js/commit/c676ecb5a0f54677b9f3340c3ef2cf42225453bb).
  It writes named or JavaScript actions that the viewer detects. The
  matching `print({});` literal is a compatibility input. The referenced
  viewer code reads the action, while jsPDF separately implements writing it.
- The [MIT jsPDF encryption wrapper](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/libs/pdfsecurity.js)
  uses separate MD5 and FPDF-derived RC4 source components. The examined
  [PDFKit encryption implementation](https://github.com/foliojs/pdfkit/blob/v0.11.0/lib/security.js)
  uses CryptoJS words and its own security handler. The
  [FPDF extension](https://www.fpdf.org/en/script/script37.php) and
  jsPDF share standard PDF password padding and permission bits. The review
  confirmed the FPDF RC4 copy. The wrapper has no further verified copy.
- [`createSmallArc`](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/modules/context2d.js#L2535-L2566)
  implements Riškus's published circular-arc formula. The
  [cited Hans Muller article](https://hansmuller-flex.blogspot.com/2011/10/more-about-approximating-circular-arcs.html)
  discusses the same intermediate values and grants CC BY 3.0 for its
  ActionScript example. The example source could not be recovered for a
  direct comparison, so the extent of any software adaptation and any
  applicable example terms remain unresolved.

The PDF vendors' composition remains partial. A complete claim needs the
image-writer provenance, the arc example comparison, and a reproducible
source pairing for the remaining svg2pdf TypeScript paths or equivalent
supplier evidence for code retained in each wrapper. The original data
release and adaptations' license gaps stay visible with their matched
shipped regions.

## UMD runtime requirements

| Calling supplier | Requirement | When used | Resolution for this ZIP |
| --- | --- | --- | --- |
| jsPDF 4.2.1 | html2canvas `^1.0.0-rc.5` | HTML rendering via canvas or context2d | External, consumer-selected version |
| jsPDF 4.2.1 | DOMPurify `^3.3.1` | Sanitizing HTML string input | External, consumer-selected version |
| jsPDF 4.2.1 | canvg `^3.0.11` | `addSvgAsImage` | External, consumer-selected version |
| svg2pdf.js 2.7.0 | jsPDF `^4.0.0 \|\| ^3.0.0 \|\| ^2.0.0` | UMD factory initialization | Matching jsPDF 4.2.1 files in the same ZIP |

Both supplier UMD pairs have CommonJS, AMD and browser-global routes in the
[jsPDF HTML source](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/modules/html.js),
[jsPDF SVG source](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/modules/svg.js),
and [svg2pdf UMD build configuration](https://github.com/yWorks/svg2pdf.js/blob/886439cd56a4de05db4e92d2afc264e51b1d6a16/rollup.config.mjs).
The [jsPDF npm manifest](https://registry.npmjs.org/jspdf/4.2.1)
declares core-js for its separately built polyfills distribution. The examined
jsPDF UMD files provide no core-js loader evidence. A consumer may supply an
external peer even when the ZIP carries a matching provider. The report records
the provider that shipped in the archive and identifies the requirement on
the calling supplier.

## Source paths reviewed

The source column is relative to each supplier's pinned repository unless it
identifies an npm dependency. Supplier-path rows with no separate origin
listed retain the supplier attribution and reviewed evidence level.

### jspdf

| Source | Evidence | Origin or gap |
| --- | --- | --- |
| `src/libs/globalObject.js` | Exact Git content | Supplier source |
| `src/libs/console.js` | Exact Git content | Supplier source |
| `src/libs/FileSaver.js` | Exact Git content | Adapted FileSaver, verified |
| `src/libs/rgbcolor.js` | Exact Git content | Adapted Stoyan Stefanov RGB parser, license identifier unresolved |
| `src/libs/AtobBtoa.js` | Git content with CRLF map normalization | Supplier source |
| `src/libs/md5.js` | Exact Git content | Joseph Myers and Owen Leong adaptation, license unresolved |
| `src/libs/rc4.js` | Exact Git content | Adapted FPDF Protection code, named FPDF license |
| `src/libs/pdfsecurity.js` | Exact Git content | MIT supplier encryption wrapper around separately attributed MD5 and FPDF-derived RC4 |
| `src/libs/pdfname.js` | Exact Git content | Supplier source |
| `src/jspdf.js` | UMD preprocessor branches differ | Supplier source |
| `src/modules/acroform.js` | Exact Git content | Supplier source |
| `src/modules/addimage.js` | Exact Git content | Image writer 201–319 declares a pdf.js port. Original repository, revision and license unresolved |
| `src/modules/annotations.js` | Exact Git content | Supplier source |
| `src/modules/arabic.js` | Exact Git content | Matched Arabic presentation forms data in 24–101. Exact data release and license unresolved |
| `src/modules/autoprint.js` | Exact Git content | Supplier action writer with PDF.js viewer compatibility requirement |
| `src/modules/canvas.js` | Exact Git content | Supplier source |
| `src/modules/cell.js` | Exact Git content | Supplier source |
| `src/libs/fontFace.js` | Exact Git content | Supplier source |
| `src/modules/context2d.js` | Exact Git content | Formula and cited arc example verified. Example code comparison unresolved |
| `fflate@0.8.1/esm/browser.js` | Exact lock-pinned npm content | Two mapped UZIP.js-derived Huffman tree regions |
| `src/modules/filters.js` | Exact Git content | Supplier source |
| `src/modules/fileloading.js` | UMD preprocessor branches differ | Supplier source |
| `src/modules/html.js` | UMD preprocessor branches differ | Observed optional html2canvas and DOMPurify routes |
| `src/modules/javascript.js` | Exact Git content | Supplier source |
| `src/modules/outline.js` | Exact Git content | Supplier source |
| `src/modules/jpeg_support.js` | Exact Git content | Matched adaptation of 64lines JPEG dimensions algorithm. License unresolved |
| `iobuffer@5.4.0/lib-esm/text.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `iobuffer@5.4.0/lib-esm/IOBuffer.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `pako@2.1.0/dist/pako.esm.mjs` | Exact lock-pinned npm content | Declared zlib port with mapped Adler-32 adaptation |
| `fast-png@6.4.0/lib-esm/helpers/crc.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `fast-png@6.4.0/lib-esm/helpers/unfilter.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `fast-png@6.4.0/lib-esm/helpers/applyUnfilter.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `fast-png@6.4.0/lib-esm/helpers/decodeInterlaceAdam7.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `fast-png@6.4.0/lib-esm/helpers/decodeInterlaceNull.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `fast-png@6.4.0/lib-esm/helpers/signature.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `fast-png@6.4.0/lib-esm/helpers/text.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `fast-png@6.4.0/lib-esm/internalTypes.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `fast-png@6.4.0/lib-esm/PngDecoder.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `fast-png@6.4.0/lib-esm/types.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `fast-png@6.4.0/lib-esm/index.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `src/modules/png_support.js` | Exact Git content | Supplier source |
| `src/libs/omggif.js` | Exact Git content | Adapted omggif, verified |
| `src/libs/JPEGEncoder.js` | Exact Git content | Adobe BSD-3-Clause and Andreas Ritter port, verified |
| `src/modules/gif_support.js` | Exact Git content | Supplier source |
| `src/libs/BMPDecoder.js` | Exact Git content | Adapted shaozilee BMP decoder under MIT, verified |
| `src/modules/bmp_support.js` | Exact Git content | Supplier source |
| `src/libs/WebPDecoder.js` | Exact Git content | WebM decoder adaptation and separate MIT parser, verified |
| `src/modules/webp_support.js` | Exact Git content | Supplier source |
| `src/modules/rgba_support.js` | Exact Git content | Supplier source |
| `src/modules/setlanguage.js` | Exact Git content | Supplier source |
| `src/modules/split_text_to_size.js` | Git content with CRLF map normalization | Supplier source |
| `src/modules/standard_fonts_metrics.js` | Exact Git content | Adobe Core 14 AFM-derived fontMetrics block, verified |
| `src/modules/ttfsupport.js` | Exact Git content | Supplier source |
| `src/modules/svg.js` | UMD preprocessor branches differ | Observed optional canvg route |
| `src/modules/total_pages.js` | Exact Git content | Supplier source |
| `src/modules/viewerpreferences.js` | Exact Git content | Supplier source |
| `src/modules/xmp_metadata.js` | Exact Git content | Supplier source |
| `src/modules/utf8.js` | Exact Git content | Supplier source |
| `src/modules/vfs.js` | Exact Git content | Supplier source |
| `src/libs/bidiEngine.js` | Exact Git content | Adapted MIT Bidi engine and exact Unicode 8.0.0 bidi class data, verified |
| `src/libs/ttffont.js` | Exact Git content | Mapped early PDFKit TrueType methods. Macintosh glyph vocabulary removed from shipped UMDs |

### svg2pdf

| Source | Evidence | Origin or gap |
| --- | --- | --- |
| `tslib@2.4.0/tslib.es6.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `src/utils/rgbcolor.ts` | Pinned Git path, absent map content | Adapted Stoyan Stefanov RGB parser, TypeScript and minified UMD replay verified. License identifier unresolved |
| `src/fill/ColorFill.ts` | Pinned Git path, absent map content | Supplier source |
| `src/context/attributestate.ts` | Pinned Git path, absent map content | Supplier source |
| `src/context/context.ts` | Pinned Git path, absent map content | Supplier source |
| `cssesc@3.0.0/cssesc.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `src/context/referenceshandler.ts` | Pinned Git path, absent map content | Supplier source |
| `src/utils/geometry.ts` | Pinned Git path, absent map content | Supplier source |
| `src/utils/path.ts` | Pinned Git path, absent map content | Supplier source |
| `src/utils/node.ts` | Pinned Git path, absent map content | Supplier source |
| `src/markerlist.ts` | Pinned Git path, absent map content | Supplier source |
| `src/utils/constants.ts` | Pinned Git path, absent map content | Supplier source |
| `src/utils/misc.ts` | Pinned Git path, absent map content | Supplier source |
| `src/utils/parsing.ts` | Pinned Git path, absent map content | Supplier source |
| `font-family-papandreou@0.2.0-patch1/index.js` | Exact lock-pinned npm content | Fork of font-family 0.2.0, recorded as pedigree |
| `src/utils/fonts.ts` | Pinned Git path, absent map content | Supplier source |
| `src/utils/bbox.ts` | Pinned Git path, absent map content | Supplier source |
| `src/utils/transform.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/svgnode.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/nonrenderednode.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/gradient.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/lineargradient.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/radialgradient.ts` | Pinned Git path, absent map content | Supplier source |
| `src/fill/GradientFill.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/pattern.ts` | Pinned Git path, absent map content | Supplier source |
| `src/fill/PatternFill.ts` | Pinned Git path, absent map content | Supplier source |
| `src/fill/parseFill.ts` | Pinned Git path, absent map content | Supplier source |
| `src/applyparseattributes.ts` | Pinned Git path, absent map content | Supplier source |
| `src/utils/applyclippath.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/renderednode.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/graphicsnode.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/geometrynode.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/line.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/symbol.ts` | Pinned Git path, absent map content | Supplier source |
| `src/context/viewport.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/use.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/rect.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/ellipsebase.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/ellipse.ts` | Pinned Git path, absent map content | Supplier source |
| `src/utils/text.ts` | Pinned Git path, absent map content | Supplier source |
| `src/textchunk.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/text.ts` | Pinned Git path, absent map content | Supplier source |
| `svgpath@2.5.0/lib/path_parse.js` | Exact lock-pinned npm content | Esprima and Raphaël adaptations in two separate mapped regions |
| `svgpath@2.5.0/lib/matrix.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `svgpath@2.5.0/lib/transform_parse.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `svgpath@2.5.0/lib/a2c.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `svgpath@2.5.0/lib/ellipse.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `svgpath@2.5.0/lib/svgpath.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `svgpath@2.5.0/index.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `src/nodes/path.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/image.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/traverse.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/polygon.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/void.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/marker.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/circle.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/polyline.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/containernode.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/svg.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/group.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/anchor.ts` | Pinned Git path, absent map content | Supplier source |
| `src/nodes/clippath.ts` | Pinned Git path, absent map content | Supplier source |
| `src/parse.ts` | Pinned Git path, absent map content | Supplier source |
| `specificity@0.4.1/dist/specificity.mjs` | Exact lock-pinned npm content | Embedded npm dependency |
| `src/context/stylesheets.ts` | Pinned Git path, absent map content | Supplier source |
| `src/context/textmeasure.ts` | Pinned Git path, absent map content | Supplier source |
| `src/svg2pdf.ts` | Pinned Git path, absent map content | Supplier source |
