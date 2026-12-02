# Reproduce the PDF supplier evidence

The published ZIP reader uses reviewed pins and local supplier maps. This
maintainer check independently replays the generated Babel helpers and the
svg2pdf RGBColor evidence for Highcharts Core 13.1.1. It also verifies either
supplier's complete UMD build when given a rebuilt supplier checkout.

See the [PDF supplier source audit](core-zip-source-audit.md) for the full
source-path inventory, embedded data and UMD runtime requirements.

From the Highcharts repository root after `npm ci`, download the exact inputs to
a scratch directory.

```sh
inputs="$(mktemp -d)"
jspdf_revision=4562ce8aa35bd5ecd98cd5e262e3da2af96476f6
svg2pdf_revision=886439cd56a4de05db4e92d2afc264e51b1d6a16
curl -fsSL https://code.highcharts.com/zips/Highcharts-13.1.1.zip -o "$inputs/core.zip"
curl -fsSL https://registry.npmjs.org/jspdf/-/jspdf-4.2.1.tgz -o "$inputs/jspdf.tgz"
curl -fsSL https://registry.npmjs.org/svg2pdf.js/-/svg2pdf.js-2.7.0.tgz -o "$inputs/svg2pdf.tgz"
curl -fsSL https://registry.npmjs.org/@babel/helpers/-/helpers-7.28.3.tgz -o "$inputs/babel-helpers.tgz"
curl -fsSL https://registry.npmjs.org/terser/-/terser-5.43.1.tgz -o "$inputs/terser-5.43.1.tgz"
curl -fsSL https://registry.npmjs.org/terser/-/terser-5.33.0.tgz -o "$inputs/terser-5.33.0.tgz"
curl -fsSL https://registry.npmjs.org/typescript/-/typescript-5.6.2.tgz -o "$inputs/typescript-5.6.2.tgz"
curl -fsSL "https://raw.githubusercontent.com/parallax/jsPDF/$jspdf_revision/package-lock.json" -o "$inputs/jspdf-lock.json"
curl -fsSL "https://raw.githubusercontent.com/yWorks/svg2pdf.js/$svg2pdf_revision/package-lock.json" -o "$inputs/svg2pdf-lock.json"
curl -fsSL "https://raw.githubusercontent.com/yWorks/svg2pdf.js/$svg2pdf_revision/src/utils/rgbcolor.ts" -o "$inputs/rgbcolor.ts"
node tools/sbom/core-zip-replay.mjs --zip "$inputs/core.zip" --inputs "$inputs"
```

To reproduce the jsPDF UMDs and maps, run the pinned release configuration
with the build timestamp shown in the published banner. Restore CRLF in two
input files to match the published map source contents. The build needs Node
26, npm 11 and the supplier lock.

```sh
mkdir "$inputs/jspdf-release"
curl -fsSL "https://codeload.github.com/parallax/jsPDF/tar.gz/$jspdf_revision" -o "$inputs/jspdf-source.tgz"
tar -xzf "$inputs/jspdf-source.tgz" --strip-components=1 -C "$inputs/jspdf-release"
(
  cd "$inputs/jspdf-release" &&
  npm ci --ignore-scripts --no-audit --no-fund &&
  mv dist dist-reference &&
  node --input-type=module - <<'NODE'
import { readFile, writeFile } from 'node:fs/promises';
import { mock } from 'node:test';

for (const file of ['src/libs/AtobBtoa.js', 'src/modules/split_text_to_size.js']) {
    const source = await readFile(file, 'utf8');
    await writeFile(file, source.replace(/\r?\n/g, '\r\n'));
}
mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-03-17T11:11:27.056Z') });
process.argv.push('--config', 'rollup.config.js');
await import('./node_modules/rollup/dist/bin/rollup');
NODE
)
node tools/sbom/core-zip-replay.mjs --zip "$inputs/core.zip" --inputs "$inputs" \
  --jspdf-rebuild "$inputs/jspdf-release"
```

To reproduce the svg2pdf UMDs and maps:

```sh
mkdir "$inputs/svg2pdf-release"
curl -fsSL "https://codeload.github.com/yWorks/svg2pdf.js/tar.gz/$svg2pdf_revision" -o "$inputs/svg2pdf-source.tgz"
tar -xzf "$inputs/svg2pdf-source.tgz" --strip-components=1 -C "$inputs/svg2pdf-release"
(
  cd "$inputs/svg2pdf-release" &&
  npm ci --ignore-scripts --no-audit --no-fund &&
  mv dist dist-reference &&
  npm run build
)
node tools/sbom/core-zip-replay.mjs --zip "$inputs/core.zip" --inputs "$inputs" \
  --svg2pdf-rebuild "$inputs/svg2pdf-release"
```

The verifier checks the supplier tarball SHA-512 values, the shipped UMD member
hashes, the adjacent supplier map hashes and the two supplier release-lock
hashes. It validates the Terser and TypeScript tarballs against those locks
before executing the compiler entries. The verifier uses the repository's
installed dependencies and needs no network access.

To verify Hans Muller's original CC BY 3.0 ActionScript and its two mapped
jsPDF adaptations, save the exact archived attachment and pass it to the verifier.

```sh
curl -fsSL "https://web.archive.org/web/20201018133641id_/https://sites.google.com/site/hansmuller/flex-blog/PathArcUtils.as" \
  -o "$inputs/PathArcUtils.as"
node tools/sbom/core-zip-replay.mjs --zip "$inputs/core.zip" --inputs "$inputs" \
  --path-arc-utils "$inputs/PathArcUtils.as"
```

The verifier pins the ActionScript's original bytes, including line endings.
It checks the small-arc method body after removing ActionScript declaration
syntax. For general arcs it compares the epsilon, loop condition, inherited
loop statements and return value. Both published maps must have positive
spans for both regions.

To verify the exact Stack Overflow answer cited by the fflate author, pass
the Stack Exchange API response for revision 2. The verifier checks the
post, revision, author, license and UTF-8 HTML body digest. It compares
the ordered mask-and-shift pairs against the four-line region in each
pinned jsPDF supplier map and counts the positive generated spans.

```sh
curl -fsSL 'https://api.stackexchange.com/2.3/revisions/1B2B4BA0-2B5E-4B63-A740-E54F73557A11?site=stackoverflow&filter=withbody' \
  -o "$inputs/fflate-bit-reversal-revision.json"
node tools/sbom/core-zip-replay.mjs --zip "$inputs/core.zip" --inputs "$inputs" \
  --fflate-bit-reversal "$inputs/fflate-bit-reversal-revision.json"
```

- For jsPDF, compare seven unminified helper ASTs to the generated definitions
  in `@babel/helpers@7.28.3`. The AST comparison strips syntax offsets and
  normalizes references to the helper names Rollup binds. Replay the normalized
  minified output with Terser 5.43.1 and require all 230 individually pinned
  helper spans in the replay map.
- jsPDF's release build uses Rollup 2.80.0, Babel, the UMD preprocessing and
  version-replacement plugins, and Terser 5.43.1 from its release lock. Both
  UMDs and both complete maps match the official npm distribution and the
  UMDs match the ZIP members. Each replayed map binds 46 supplier inputs and
  15 dependency inputs. It preserves the mapped text after preprocessing or
  version substitution in four supplier files, and preserves exact dependency
  text in the other cohort. The SHA-256 check covers the complete generated
  wrapper, including the license banner, interop code, and Babel helpers.
- For svg2pdf, compile the pinned RGBColor TypeScript source with TypeScript
  5.6.2 and compare its declaration AST to the shipped unminified UMD. Replay
  the normalized minified output with Terser 5.33.0. Verify 9,038 and 762
  same-source spans in the original supplier maps. Their RGBColor entries
  omit source contents, so the TypeScript compilation supplies the provenance
  check for those exact generated bytes.
- The release build uses Rollup 4.22.4, TypeScript 5.6.2 and Terser 5.33.0
  from the pinned supplier lock. Both complete UMDs and maps match the official
  npm distribution byte for byte. The verifier checks the lock and build
  inputs and recomputes the SHA-256 of a JSON array of `[mapPath, fileSha256]`
  pairs ordered by source path. Each map has positive generated spans for
  the same 56 TypeScript sources and 11 embedded npm dependency paths.

Both minifier comparisons remove the outer Rollup license banner and source
map trailer before checking equality. The ZIP-member checks cover the complete
shipped files, including that framing. See the
[jsPDF Rollup settings](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/rollup.config.js)
and [svg2pdf Rollup settings](https://github.com/yWorks/svg2pdf.js/blob/886439cd56a4de05db4e92d2afc264e51b1d6a16/rollup.config.mjs).
