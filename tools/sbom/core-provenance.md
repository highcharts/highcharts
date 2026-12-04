# Published Core 13.1.1 file provenance

The npm file index uses package-relative paths. All 2,994 files match the corresponding blobs in [highcharts-dist](https://github.com/highcharts/highcharts-dist/tree/7f33c41a0cf981182701abc77f1f6829b5f22838). The asset and compiled-code cohorts use the [release source revision](https://github.com/highcharts/highcharts/tree/81b13135ebaf3a2bedc9383b7f4aa84bde77eda6).

| ZIP cohort | Files | Indexed to source paths | Transform |
| --- | ---: | --- | --- |
| SVG graphics | 173 | `gfx/` to `gfx/`, `graphics/` to `samples/graphics/` | Identity |
| Stylesheets | 25 | `code/css/` to `css/` | Identity |
| PNG, JPEG and GIF graphics | 151 | `gfx/` to `gfx/`, `graphics/` to `samples/graphics/` | UTF-8 decode and re-encode |
| WOFF and WOFF2 fonts | 8 | `gfx/` to `gfx/`, `graphics/` to `samples/graphics/` | UTF-8 decode and re-encode |

| Compiled-code cohort | ZIP files | npm files | Evidence |
| --- | ---: | ---: | --- |
| Modern ESM | 1,009 | 1,058 | TypeScript 5.9.3 compiler output and release metadata substitutions |
| ES5 ESM | 1,058 | 0 | Byte-identical TypeScript 5.9.3 compiler output |
| Locale bundles | 27 | 12 | Nine ZIP and six npm bundles with exact compiled locale tables and SWC replay |
| ESM product shims | 9 | 6 | Three relative-import shims with exact SWC replay in both archives |

The UTF-8 conversion replaces invalid byte sequences. Each cohort digest is SHA-256 of UTF-8 `JSON.stringify` output for `[indexedPath, memberSha256]` pairs sorted by path, followed by one LF. The published reader records the expected count and digest of each cohort. A changed count or digest appears in `fileProvenance.unavailable`, and the CycloneDX metadata carries a VCS reference for each verified cohort. Product composition remains partial.

## Reproduce the audit

`fileProvenance.status` describes the files in one archive. It is `complete`
when every indexed member has evidence and `partial` when any member lacks it.
The CycloneDX composition separately describes knowledge of components and
their dependencies. For example, a verified jsPDF bundle can still contain
copied code whose original supplier is unresolved.

Each Core report records its generation time in UTC. In the Highcharts GitHub
Actions workflow, the report also identifies Highsoft AS as its producer and
links to the generator at the workflow commit. A fresh run generates a new
document timestamp and SHA-256, even when the archive and component evidence
are identical.

Use local checkouts of the source and distribution repositories with the pinned commits available. From the Highcharts checkout, generate the report with the published reader, then compare its file index with the pinned Git blobs. The reader verifies npm tarball integrity and records SHA-256 for each regular archive member.

```sh
node tools/sbom/published.mjs --product core --version 13.1.1 --output core-13.1.1-report
CORE_SOURCE=/path/to/highcharts CORE_DIST=/path/to/highcharts-dist node --input-type=module <<'EOF'
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const report = 'core-13.1.1-report/';
const index = JSON.parse(readFileSync(report + 'index.json'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const graphics = /^(?:gfx|graphics)\//;
const selectors = {
    'distribution-files': () => true,
    'svg-graphics': path => graphics.test(path) && path.endsWith('.svg'),
    stylesheets: path => path.startsWith('code/css/') && path.endsWith('.css'),
    'raster-graphics': path => graphics.test(path) && /\.(?:png|jpe?g|gif)$/.test(path),
    fonts: path => graphics.test(path) && /\.woff2?$/.test(path)
};

for (const artifact of index.products.core.artifacts) {
    const repo = artifact.channel === 'npm' ? process.env.CORE_DIST : process.env.CORE_SOURCE;
    const raw = readFileSync(report + artifact.fileIndex);
    assert.equal(hash(raw), artifact.fileIndexSha256);
    for (const cohort of artifact.fileProvenance.verified.filter(({ id }) => Object.hasOwn(selectors, id))) {
        const pairs = JSON.parse(raw).filter(([path]) => selectors[cohort.id](path));
        pairs.sort(([left], [right]) => left < right ? -1 : Number(left > right));
        for (const [path, expected] of pairs) {
            const mapping = cohort.paths.find(rule => path.startsWith(rule.indexedPrefix));
            const source = mapping.sourcePrefix + path.slice(mapping.indexedPrefix.length);
            const original = execFileSync('git', ['-C', repo, 'cat-file', 'blob', `${cohort.revision}:${source}`], {
                maxBuffer: 16 * 1024 * 1024
            });
            const emitted = cohort.transform === 'Identity' ? original : Buffer.from(original.toString('utf8'), 'utf8');
            assert.equal(hash(emitted), expected, path);
        }
        assert.equal(pairs.length, cohort.files);
        assert.equal(hash(JSON.stringify(pairs) + '\n'), cohort.sha256);
        console.log(artifact.channel, cohort.id, pairs.length, cohort.sha256);
    }
}
EOF
```

To audit the compiled cohorts, work from the pinned release source checkout
with dependencies from its lockfile. Build the two TypeScript trees into
temporary directories without bundling. The compiler package in the release
lock is TypeScript 5.9.3.

```sh
WORK=$(mktemp -d)
cd "$CORE_SOURCE"
node node_modules/typescript/lib/tsc.js -p ts --outDir "$WORK/modern" --tsBuildInfoFile "$WORK/modern.tsbuildinfo"
node node_modules/typescript/lib/tsc.js -p ts/masters-es5 --outDir "$WORK/es5"
```

- Use the file index to select all `.js` under npm `es-modules/`, ZIP
  `code/es-modules/`, or ZIP `code/es5/es-modules/`. Strip that prefix and
  read the compiler output at the same relative path. Verify each hash against
  the index. For modern output also accept the released substitutions
  `@product.version@` → `13.1.1`, `@product.date@` → `2026-09-20`, and
  `@product.name@` → `Highcharts`.
- For `fr-FR`, `nb-NO`, and `zh-CN`, locate the `setOptions` object in
  `modern/masters/i18n/<locale>.src.js` and compare the object text with each
  released unminified locale under `i18n/`, `esm/i18n/`, and `es5/i18n/`
  where present. For `esm/highstock`, `esm/highmaps`, and
  `esm/highcharts-gantt`, check that the unminified shims import their shipped
  relative primary bundle and product module and export the primary chart
  object.
- Run `tools/libs/scripts-minify.js` on each released locale or shim
  `.src.js` with its `isModule` argument true for paths under `esm/`.
  Compare the replayed JavaScript byte for byte with the shipped `.js` and
  compare any shipped `.js.map` with the replayed map. Recalculate each
  selected cohort's sorted path-and-hash digest from the verified files.

## Reproduce compiler and bundler helper evidence

- Verify the TypeScript tarballs against npm integrity. Use TypeScript 5.9.3
  to emit ES5 for a class that extends another class, an async function, an
  object rest and spread, and an array spread. Compile the subclass again with
  the verified TypeScript 3.9.10 tarball for the older `__extends` body.
  Extract each initializer's fallback function. Normalize its formatting
  with SWC with compression and mangling disabled. Compare that complete
  function with the released declarations. The older template is a reference
  match. It does not identify the compiler used for the complete UMD bundle.
  For minified files, replay the unminified bundle and require matching
  minified bytes and source map. Count positive generated ranges only when
  both adjacent map points fall within the same verified fallback body.
  These ranges can overlap first-party module attribution.
- Verify the webpack 5.110.2 tarball against npm integrity and match the
  installed generator files with the tar members. Instantiate the runtime
  template with both modern and ES5 output features. Generate the four
  named helper modules using their `generate()` methods and the require
  function using `JavascriptModulesPlugin.renderRequire()`. Match the
  resulting blocks, including the require scope and module cache
  declarations, in the unminified files. The reader uses the raw source-map
  mappings from an exact SWC replay to record which helper bytes survive
  in each minified file.


## Reproduce the ZIP examples and release data

In a checkout of the pinned source revision, install the release lock with
`npm ci` and run `npx gulp dist-examples --product Highcharts`. Compare
`build/dist/highcharts/index.html` and every `examples/<slug>/index.html` under
that directory with the same paths in the ZIP. All 171 pages match byte for
byte, including the three samples where the template truncated a script.
The four JSON members under `code/i18n/` match `i18n/highcharts/` in that
checkout. Its `SECURITY.md` matches the same path in the ZIP.

The release Venn utility credits Ben Frederickson for its layout algorithm.
The Highcharts author introduced the label optimizer in
[the Venn implementation commit](https://github.com/highcharts/highcharts/commit/fcf00a4cababde621c5510fba8f84832f8f67332).
The implementation shares the simplex initialization constants and reflection
and contraction steps with fmin. Its iteration bound, convergence behavior,
centroid computation, and simplex updates differ. The shipped source credits
the algorithm and imports Highcharts geometry and utilities. The inventory
retains that source credit on the matching Venn components. There is no
verified fmin package version or separately identifiable packaged fmin module.
