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
