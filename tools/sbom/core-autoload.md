# Published Core autoload targets

The Core 13.1.1 report records the finite built-in autoload targets from the
packed `es-modules/Extensions/Autoload/DependencyMapping.js` and `Loader.js`.
Both archives contain byte-identical modern copies of those two input files.
The packed mapping contains 168 option keys and 104 distinct module names.
The loader adds three factory modules and three stylesheets.

| Verified archive-local candidates for a supported caller | npm | Core ZIP |
| --- | ---: | ---: |
| Relative ESM imports, `.js` | 107 | 107 |
| Relative ESM imports, `.src.js` | 107 | 107 |
| Browser script tags, `.js` | 107 | 62 |
| Browser script tags, `.src.js` | 107 | 62 |
| Browser stylesheet links | 3 | 3 |

The script-tag layout in the ZIP lacks 44 indicator modules and the
`highcharts-gantt` bundle in each suffix. The report retains all 90 missing
paths. All 431 npm candidates are present. Every candidate present in both
archives has the same digest.

The relative import route resolves alongside the ESM autoload bundle. The
minified caller defaults to `.js` and the source caller defaults to
`.src.js`. The browser script route uses the root and suffix inferred from
the autoload script tag. It loads CSS links for styled mode and Stock Tools.
The relative ESM route skips CSS. Candidates apply when the caller and its
targets are served in the recorded archive layout. The report preserves
arbitrary `Loader.use` additions, custom `Loader.setRoot` configurations,
standalone loader placement, and deployment URLs as unresolved. The
candidate lists describe conditional selection.

## Reproduce the pin audit

Use the release archives with these SHA-256 checksums.

| Archive | SHA-256 |
| --- | --- |
| `highcharts-13.1.1.tgz` | `a5738d8c6cef098b26a661e25f9202c5a756f15c440c9c9b6ea503ac45f66109` |
| `Highcharts-13.1.1.zip` | `f3c71280ac93c59a9b069b59f5f1210e9cf4811f5d57a241c25fe5f5fa98f3d9` |

1. Parse the packed `DependencyMapping.js` with SWC 1.16.1. Confirm the
   sole exported binding is the object literal, all 168 options are unique
   literal keys, and every value is an array of literal, non-spread module
   names. Compare the sorted union of those names and the factory targets
   with `modules` in [the pin file](core-autoload-pins.json).
2. Parse the packed `Loader.js`. Verify it imports that mapping and check
   all three `files.unshift` calls and the three literal `pushUnique(files,`
   stylesheet calls. Compare the arguments against `factoryTargets` and
   `cssTargets`. Read `loadFile` to confirm the relative-root import and
   browser-element branches. Verify the two standalone input hashes from
   both archives.
3. Parse the four exact autoload caller files. In each, locate the dynamic
   import's template expression and follow the first and third identifier
   bindings to their initializers. The defaults are `./` and the caller's
   observed `.js` or `.src.js` suffix. Compare the caller hashes against
   their respective pins.
4. For every module name, form paths with the archive root or `esm/` prefix
   and each of the two suffixes. Add the unchanged CSS paths at the archive
   root. Hash each npm member and verify the Core ZIP presence flag and
   any corresponding member independently. The pin file stores
   `[memberSha256, presentInCoreZip]` for each path.

Generate the report with the published reader. Inspect the `autoload`
entry under the caller's `runtimeRequirements` evidence in `index.json`.
The same evidence appears as a CycloneDX conditional runtime property.

```sh
node tools/sbom/published.mjs --product core --version 13.1.1 --output core-13.1.1-report
```
