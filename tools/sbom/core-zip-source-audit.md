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
| jsPDF | 15 files from four npm tarballs with exact content | 46 paths. Both complete UMDs and maps reproduce byte for byte from the pinned release. Two source inputs require CRLF. Four mapped texts include the UMD preprocessing or version substitution listed below. |
| svg2pdf.js | 11 files from five npm tarballs with exact content | 56 mapped paths. The pinned source tree, release lock and Rollup configuration reproduce both UMDs and both complete maps byte for byte. |

The [replay procedure](core-zip-replay.md) verifies the seven jsPDF Babel
helpers, their 230 minified spans, the svg2pdf RGBColor declaration and both
supplier UMD pairs and maps. The jsPDF replay also verifies the exact mapped
preprocessor outputs for `src/jspdf.js`, `fileloading.js`, `html.js` and
`svg.js`. The complete file hashes cover the generated wrapper, interop
code, license and source map trailer. Region hashes use the UTF-8 mapped
source from the first through last inclusive line, including the last line
break. Source references and copyright notices with unresolved provenance
remain open below.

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
- The contributor identified TCPDF as the source of the Arabic tables in
  [September 2017](https://github.com/parallax/jsPDF/issues/12#issuecomment-328535288).
  The [September 8 demo attachment](https://github.com/MrRio/jsPDF/files/1289237/jsPDF-CustomFonts-arabic-beta.zip)
  contains the same 76 shape rows in the same order, including all 262
  values before deduplication. The September 20 [first Arabic plugin](https://github.com/parallax/jsPDF/blob/554fd73b187f2c1d8539a9ccc56c1250e247fed2/plugins/arabic.js)
  preserves the original shape, lam-alef and diacritic tables.
  [TCPDF's source file](https://github.com/tecnickcom/TCPDF/blob/d8e86f7136b8d5040902baadbe1a0e0938ff4024/include/tcpdf_font_data.php#L18221-L18327)
  has SHA-256 `f638dabefa06b48d221be90448e8dec07303bc4fa333913ebe174eb25780153c`.
  Versions 6.0.099, 6.2.12 and 6.2.13 have identical file bytes. The exact
  adopted release remains unresolved. The [file header](https://github.com/tecnickcom/TCPDF/blob/d8e86f7136b8d5040902baadbe1a0e0938ff4024/include/tcpdf_font_data.php#L7-L17)
  declares LGPL-3.0-or-later.
- The [shipped jsPDF table](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/modules/arabic.js#L24-L140)
  preserves the 76 shape groups and 242 values after removing repeated forms
  within each TCPDF row while retaining their order. It also preserves the
  lam-alef outputs with keys converted to shaped forms, five shadda
  substitutions in two representations, and the four alef keys.

| jsPDF source lines | Region | Positive spans, source / minified |
| --- | --- | ---: |
| 24–101 | Ordered shape table after removing repeated forms | 4,653 / 1,835 |
| 110–121 | Lam-alef ligatures | 694 / 89 |
| 123–129 | Hexadecimal shadda substitutions | 237 / 54 |
| 132–138 | Decimal shadda substitutions | 201 / 60 |
| 140 | Alef keys | 41 / 23 |
- The 258 names in the jsPDF [PostScript glyph table](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/libs/ttffont.js#L1172-L1174)
  match Apple's [standard Macintosh glyph order](https://developer.apple.com/fonts/TrueType-Reference-Manual/RM06/Chap6post.html)
  and the literal in early PDFKit. The table has no generated spans and
  its entries `nonmarkingreturn` and `dcroat` are absent from both UMDs.

## Reviewed source adaptations

Joseph Myers's [archived author profile](https://web.archive.org/web/20210921225400id_/http://josephmyers.com/)
identifies his JavaScript MD5 implementation among his public-domain code
contributions. The [archived source file](https://web.archive.org/web/20200924174329id_/http://www.myersdaily.org/joseph/javascript/md5.js)
matches his currently posted implementation byte for byte. Ten functions
also match the jsPDF copy after formatting and comment normalization.
jsPDF names Owen Leong as the author of changes to that implementation.
In the [original contribution](https://github.com/parallax/jsPDF/pull/2959#discussion_r508989962)
Leong also reports Myers's public-domain statement.
The named statement covers Myers's original code, and the terms for
Leong's changes remain unresolved.

Stoyan Stefanov's [archived 2006 article](https://web.archive.org/web/20060317183706id_/http://www.phpied.com/rgb-color-parser-in-javascript/)
permits use of his [linked parser source](https://web.archive.org/web/20060317184537id_/http://www.phpied.com/files/rgbcolor/rgbcolor.js).
All 143 of the author's named color entries match both the jsPDF JavaScript
and svg2pdf TypeScript adaptations. The named notice covers the inherited
parser. The [author's current download](https://www.phpied.com/files/rgbcolor/rgbcolor.js)
updates the license header to MIT and contains the same implementation
bytes as the archived file. The jsPDF copy preserves the historical
license wording.

| Source and region | Upstream comparison | Positive spans, source / minified |
| --- | --- | ---: |
| jsPDF `jpeg_support.js` 34–53 | Michael Petrov's [2010-04-06 archived 64lines C++ example](https://web.archive.org/web/20100406064657id_/http://www.64lines.com:80/jpeg-width-height) uses the same marker scan, offsets for width and height, and segment-length progression. The footer permits use of its example code in commercial and noncommercial projects. The [2012 jsPDF plugin](https://github.com/parallax/jsPDF/blob/c58c24075aca355762d057e7237096eb96e1f605/jspdf.plugin.addimage.js#L31-L34) credits 64lines. The BOM records the named reuse notice and the archive SHA-256. | 697 / 312 |
| jsPDF `addimage.js` 211–288 | [Jason Siefken's first jsPDF attribution](https://github.com/parallax/jsPDF/commit/b648c52e63e9f714fefa54ed88b05449f2eab31c) and [2012 pull request](https://github.com/parallax/jsPDF/pull/16) name pdf.js. The [fork's image writer](https://github.com/stepanini15/pdf.js/blob/a6d5121e0913345c2f6f67311117c1e8ecfef011/lib/pdf.js#L287-L324) has exactly the same body up to line endings, including its unusual transparency indexing and mask output inside the loop. The [first fork commit](https://github.com/stepanini15/pdf.js/commit/2dd1a6242a2c94b74a1bc5cc33f4fb4345ec47dc) retains the commented PHP statements whose order and text match [FPDF 1.7](https://www.fpdf.org/en/dl.php?v=17&f=zip), `fpdf.php` 1629–1661. [The fork's MIT notice](https://github.com/stepanini15/pdf.js/blob/a6d5121e0913345c2f6f67311117c1e8ecfef011/MIT-LICENSE) and the FPDF archive's `license.txt` apply to the lineage. | 2,044 / 1,022 |
| jsPDF `context2d.js` 2495–2526 and 2535–2566 | Both `createArc` and `createSmallArc` adapt [Hans Muller's original PathArcUtils.as](https://web.archive.org/web/20201018133641id_/https://sites.google.com/site/hansmuller/flex-blog/PathArcUtils.as), lines 191–216 and 229–267. The original file states CC BY 3.0. [The 2014 jsPDF port](https://github.com/parallax/jsPDF/blob/25eed3a63e9a5c88cd8e5d447b0a557801c768de/jspdf.plugin.context2d.js#L322-L414) changes normalization and sweep direction while keeping the key splitting logic. The small-arc function retains the original body after removing ActionScript syntax. | 1,422 / 466 |
| jsPDF `ttffont.js`, twenty method regions | Binary readers, font-table parsers, glyph encoders and subsetting methods correspond to the MIT-licensed JavaScript in fifteen `js/data.js` and `js/font/**` files from [PDFKit 0.2.0](https://registry.npmjs.org/pdfkit/-/pdfkit-0.2.0.tgz) and [0.3.0](https://registry.npmjs.org/pdfkit/-/pdfkit-0.3.0.tgz). The fifteen files are identical between the two integrity-verified releases. [The first jsPDF import](https://github.com/parallax/jsPDF/commit/fe0abfba74487891fda8ae697ec6ff4a65c76ffd) and [its pull request](https://github.com/parallax/jsPDF/pull/1398) do not identify the adopted release. | 18,166 / 11,709 |
| `pako@2.1.0/dist/pako.esm.mjs`, eleven port regions | The [pako port notice](https://github.com/nodeca/pako/blob/3c06216518c259b569a5168dee867e6dabbe5160/lib/zlib/README) names zlib 1.2.8 and distinguishes the Zlib license and JavaScript contributions under MIT. The [pako release notes](https://github.com/nodeca/pako/blob/3c06216518c259b569a5168dee867e6dabbe5160/CHANGELOG.md#L9-L12) record the sync to 1.2.12. The [updated zlib symbol buffer](https://github.com/madler/zlib/blob/21767c654d31d2dccdde4330529775c6c5fd5389/deflate.c#L327-L377) and [pako port](https://github.com/nodeca/pako/blob/3c06216518c259b569a5168dee867e6dabbe5160/lib/zlib/deflate.js#L1514-L1564) verify that sync in shipped code. | 167,311 / 34,997 |
| `fflate@0.8.1/esm/browser.js` 428–443 and 457–485 | [fflate](https://github.com/101arrowz/fflate/blob/9febd5eba1351de9ac2a1713a916cdb696f891ee/src/index.ts#L431-L489) credits UZIP.js in the Huffman tree builder. Both the three-index queue merge and the code-length debt adjustment correspond to the historical [Photopea implementation](https://github.com/photopea/UZIP.js/blob/69774e0b63916dcd5f02de7ad381d02711fb4e28/UZIP.js#L510-L544), whose [MIT notice](https://github.com/photopea/UZIP.js/blob/69774e0b63916dcd5f02de7ad381d02711fb4e28/LICENSE) is preserved. The adopted revision remains unresolved. | 1,325 / 431 |
| `svgpath@2.5.0/lib/path_parse.js` 114–173 | The file credits Esprima in the digit scan, decimal and exponent branches. The distinctive leading-zero comment and sequence agree with [historical Esprima](https://github.com/ariya/esprima/blob/1e91147a297be06fab564e45378a015b32ec3f12/esprima.js#L839-L898), under [BSD-2-Clause](https://github.com/ariya/esprima/blob/1e91147a297be06fab564e45378a015b32ec3f12/LICENSE.BSD). The adopted release remains unresolved. | 1,330 / 147 |
| `svgpath@2.5.0/lib/path_parse.js` 185–207 | The file credits Raphaël in command grouping. The repeated moveto, Catmull–Rom and ordinary command branches agree with [historical Raphaël](https://github.com/DmitryBaranovskiy/raphael/blob/7ba1a8258be64fdb517bc78fde44ff0e6188ca05/raphael.js#L946-L982), under [MIT](https://github.com/DmitryBaranovskiy/raphael/blob/7ba1a8258be64fdb517bc78fde44ff0e6188ca05/raphael.js#L1-L19). The adopted release remains unresolved. | 527 / 63 |

The original `PathArcUtils.as` is 10,850 bytes. Its SHA-256 is
`ea2d500161d719f864a67ea1d2d06bee79f5d908e84ef553124119451912864e`.
The [archived file cabinet](https://web.archive.org/web/20201018133816id_/https://sites.google.com/site/hansmuller/flex-blog)
identifies the attachment as `wuid:gx:10bf59959efdd643`, revision 1,
uploaded by Hans Muller on October 20, 2011. The raw archive URL above
follows the recorded redirect to the original attachment response.
The optional [maintainer verifier](core-zip-replay.md) checks those exact
bytes and the positive mapped spans in both jsPDF wrappers. It compares the
full small-arc body and the preserved epsilon, loop conditions, loop
statements and return value of the wider method. The wider method has
781 source-build and 191 minified spans. The small-arc method has 641
source-build and 275 minified spans.

The nested source audit checked the embedded module files, manifests and
distributed notices in the nine lock-pinned npm packages. The embedded
`font-family-papandreou` parser differs from integrity-verified
[`font-family@0.2.0`](https://registry.npmjs.org/font-family/-/font-family-0.2.0.tgz)
in its whitespace handling for unquoted family names. The report records
the parent package under CycloneDX pedigree. No separate origin notice was
identified in the embedded files of `fast-png`, `iobuffer`, `tslib`,
`cssesc` or `specificity`. The PNG and SVG arc specification references
describe formats and algorithms implemented in those modules.

- The pako `lib/zlib` sources account for all eleven port regions. The
  component covers compression, decompression, Adler-32, CRC-32, zlib
  messages and constants, stream and gzip-header structures, Huffman
  trees and decoding tables, and the fast decode path. The DEFLATE length
  and distance arrays match the zlib 1.2.8 C tables, including the older
  sentinel values for the last two invalid length codes. The copied symbol
  buffer and the retained arrays give evidence of both upstream versions.
  Pako's higher-level JavaScript wrappers, buffer utility and UTF-8 routines
  carry no separate origin in the reviewed source. The version record
  identifies the original zlib base and later re-sync as ancestry of the
  JavaScript port. [Pinned pako source](https://github.com/nodeca/pako/tree/3c06216518c259b569a5168dee867e6dabbe5160/lib) · [zlib 1.2.8 decode tables](https://github.com/madler/zlib/blob/50893291621658f355bc5b4d450a8d06a563053d/inftrees.c#L59-L74)
- The mapped part of fflate consists primarily of compression, Adler-32
  and initialization. The inflate function and ZIP handling have no
  generated spans. The fixed DEFLATE tables are format values. fflate creates
  the reverse-bit table at runtime. The [first source](https://github.com/101arrowz/fflate/blob/81fba55bcd3f7a8af6a71f1aeaa91a3f49ffd7ad/src/flate.ts#L20-L29)
  used 32-bit masks and credited UZIP.js. [The December 2020 change](https://github.com/101arrowz/fflate/commit/46c06cbe2550342660b1be0b90a20022229bb35a)
  switched to 16-bit masks and changed the credit to Stack Overflow. The
  four emitted lines of `esm/browser.js` (61–64) have 178 source-build and
  109 minified spans. The ZIP report records the exact region and its SHA-256
  `16fd92ea1488acb3ff48d9b7b422ca46be5b0aa30756039c099306a7ff8dc24b`.
  [The fflate author’s December 2020 comment](https://github.com/101arrowz/fflate/issues/18#issuecomment-750953770)
  identifies [ZER0’s answer 60227327](https://stackoverflow.com/a/60227327)
  and explains the final shift for the 15-bit table. Revision 2 was the
  published revision at adoption. Its four lower 16-bit mask pairs and
  shift directions match the emitted fflate code. The exact revision
  identifies ZER0 and CC BY-SA 4.0 and has UTF-8 HTML body SHA-256
  `069fea36823c07808cccfb8efef62a834fbd10b696061a4f9dbb47895f378d91`.
  The report applies those upstream terms to the mapped adaptation. The
  separate UZIP.js Huffman adaptations retain their source component.
  [Revision 2 API record](https://api.stackexchange.com/2.3/revisions/1B2B4BA0-2B5E-4B63-A740-E54F73557A11?site=stackoverflow&filter=withbody)
  · [Stack Overflow licensing](https://stackoverflow.com/help/licensing)
- The original svgpath `a2c.js` change translates the SVG endpoint-to-center
  equations and the cited unit-arc approximation into its own
  implementation. Its Math Stack Exchange citation contains calculations
  and no program listing. The package's Git history follows the changing
  port's own implementation and the later standalone package explicitly
  credits extraction from svgpath. [Original svgpath commit](https://github.com/fontello/svgpath/commit/6747e2d86f15b216ff588b767eabd9ee934f92f6) · [SVG 1.1 equations](https://www.w3.org/TR/SVG11/implnote.html#ArcImplementationNotes) · [Cited arc derivation](https://math.stackexchange.com/a/873589) · [Downstream extraction](https://github.com/colinmeinke/svg-arc-to-cubic-bezier)

## Source references and remaining gaps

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

The PDF vendors' composition remains partial. A complete claim needs
resolution of the remaining source attributions and the scope of copied
regions. The complete UMD replays establish which source was built.

- The PDFKit comparison strips formatting syntax and compares method
  bodies, including distinctive blocks preserved inside edited methods.
  It covers `Data`, font directory and table readers, glyph handling and
  subsetting. The recorded method intervals leave out unpaired helper
  bodies, later changes inferred solely from function names, and code
  with no generated mappings. The original contributor's January
  [TextBuilder.js](https://github.com/sphilee/jsPDF-CustomFonts-support/blob/6f98cfbb2b51c5e8ac801cf6120bbe28592f6477/TextBuilder.js),
  [February 2017 customfonts.js](https://github.com/sphilee/jsPDF-CustomFonts-support/blob/82a3a9ac4b13c5b18314797d0ddcbbde4ea24938/customfonts.js)
  and [September jsPDF import](https://github.com/parallax/jsPDF/blob/fe0abfba74487891fda8ae697ec6ff4a65c76ffd/plugins/customfonts.js)
  are identical (77,136 bytes, SHA-256 `4a17162fd853e4c61b2d51d6796e9bcdacfc199a6e43ca536a3ab522eb0548a4`).
  The [first public TextBuilder commit](https://github.com/sphilee/jsPDF-CustomFonts-support/commit/d80fec9b935630fd3d0e642ef5a0faa2146d7c88)
  already contains the parser. All fifteen comparison files are identical
  across PDFKit 0.1.9, 0.2.0, 0.2.2 through 0.2.8, and 0.3.0. An upstream import revision or patch from
  the jsPDF contributor or supplier would determine the adopted PDFKit
  release and any additional inherited code.
- The TCPDF release originally used remains unresolved. Matching
  [UnicodeData 8.0.0](https://www.unicode.org/Public/8.0.0/ucd/UnicodeData.txt)
  also cannot date the underlying Unicode values because the same values
  occur in multiple Unicode releases. An original import record could
  identify the specific TCPDF release.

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
| `src/libs/rgbcolor.js` | Exact Git content | Adapted Stoyan Stefanov RGB parser with the author's archived reuse notice |
| `src/libs/AtobBtoa.js` | Git content with CRLF map normalization | Supplier source |
| `src/libs/md5.js` | Exact Git content | Joseph Myers original implementation with his public-domain statement. Terms for Owen Leong's modifications unresolved. |
| `src/libs/rc4.js` | Exact Git content | Adapted FPDF Protection code, named FPDF license |
| `src/libs/pdfsecurity.js` | Exact Git content | MIT supplier encryption wrapper around separately attributed MD5 and FPDF-derived RC4 |
| `src/libs/pdfname.js` | Exact Git content | Supplier source |
| `src/jspdf.js` | UMD preprocessor branches differ | Supplier source |
| `src/modules/acroform.js` | Exact Git content | Supplier source |
| `src/modules/addimage.js` | Exact Git content | Matched the historical pdf.js fork and earlier FPDF code to the mapped image writer region 211–288 |
| `src/modules/annotations.js` | Exact Git content | Supplier source |
| `src/modules/arabic.js` | Exact Git content | Mapped data from three TCPDF tables in five regions. TCPDF file declares LGPL-3.0-or-later. Exact adopted release unresolved |
| `src/modules/autoprint.js` | Exact Git content | Supplier action writer with PDF.js viewer compatibility requirement |
| `src/modules/canvas.js` | Exact Git content | Supplier source |
| `src/modules/cell.js` | Exact Git content | Supplier source |
| `src/libs/fontFace.js` | Exact Git content | Supplier source |
| `src/modules/context2d.js` | Exact Git content | Both mapped arc methods adapt the recovered CC BY 3.0 PathArcUtils attachment |
| `fflate@0.8.1/esm/browser.js` | Exact lock-pinned npm content | Two mapped UZIP.js-derived Huffman tree regions and ZER0’s CC BY-SA 4.0 bit-reversal adaptation |
| `src/modules/filters.js` | Exact Git content | Supplier source |
| `src/modules/fileloading.js` | UMD preprocessor branches differ | Supplier source |
| `src/modules/html.js` | UMD preprocessor branches differ | Observed optional html2canvas and DOMPurify routes |
| `src/modules/javascript.js` | Exact Git content | Supplier source |
| `src/modules/outline.js` | Exact Git content | Supplier source |
| `src/modules/jpeg_support.js` | Exact Git content | Matched adaptation of the 64lines JPEG dimensions algorithm. Michael Petrov's source-code reuse notice permits use in commercial and noncommercial projects. |
| `iobuffer@5.4.0/lib-esm/text.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `iobuffer@5.4.0/lib-esm/IOBuffer.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `pako@2.1.0/dist/pako.esm.mjs` | Exact lock-pinned npm content | Mapped zlib port regions with upstream base and later sync evidence |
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
| `src/libs/ttffont.js` | Exact Git content | Twenty regions match early PDFKit TrueType method bodies. Macintosh glyph vocabulary removed from shipped UMDs |

### svg2pdf

| Source | Evidence | Origin or gap |
| --- | --- | --- |
| `tslib@2.4.0/tslib.es6.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `src/utils/rgbcolor.ts` | Exact full UMD replay, source omitted from the map | Adapted Stoyan Stefanov RGB parser with the author's archived reuse notice. TypeScript and minified UMD replay verified. |
| `src/fill/ColorFill.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/context/attributestate.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/context/context.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `cssesc@3.0.0/cssesc.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `src/context/referenceshandler.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/utils/geometry.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/utils/path.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/utils/node.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/markerlist.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/utils/constants.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/utils/misc.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/utils/parsing.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `font-family-papandreou@0.2.0-patch1/index.js` | Exact lock-pinned npm content | Fork of font-family 0.2.0, recorded as pedigree |
| `src/utils/fonts.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/utils/bbox.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/utils/transform.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/svgnode.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/nonrenderednode.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/gradient.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/lineargradient.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/radialgradient.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/fill/GradientFill.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/pattern.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/fill/PatternFill.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/fill/parseFill.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/applyparseattributes.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/utils/applyclippath.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/renderednode.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/graphicsnode.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/geometrynode.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/line.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/symbol.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/context/viewport.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/use.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/rect.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/ellipsebase.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/ellipse.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/utils/text.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/textchunk.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/text.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `svgpath@2.5.0/lib/path_parse.js` | Exact lock-pinned npm content | Esprima and Raphaël adaptations in two separate mapped regions |
| `svgpath@2.5.0/lib/matrix.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `svgpath@2.5.0/lib/transform_parse.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `svgpath@2.5.0/lib/a2c.js` | Exact lock-pinned npm content | Supplier implementation of cited SVG and arc approximation equations |
| `svgpath@2.5.0/lib/ellipse.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `svgpath@2.5.0/lib/svgpath.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `svgpath@2.5.0/index.js` | Exact lock-pinned npm content | Embedded npm dependency |
| `src/nodes/path.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/image.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/traverse.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/polygon.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/void.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/marker.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/circle.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/polyline.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/containernode.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/svg.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/group.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/anchor.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/nodes/clippath.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/parse.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `specificity@0.4.1/dist/specificity.mjs` | Exact lock-pinned npm content | Embedded npm dependency |
| `src/context/stylesheets.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/context/textmeasure.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
| `src/svg2pdf.ts` | Exact full UMD replay, source omitted from the map | Supplier source |
