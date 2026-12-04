# Nightly distribution

`nightly_dist` builds the exact run SHA without distribution credentials. It
stages a fresh Core distribution using release metadata from the checked-out
`highcharts-dist` commit. The job verifies that the staged tree contains only
regular files and directories and rejects any `.git` entries. The artifact
includes release metadata and other hidden files.
`nightly_dist_publish` runs on `master` only, downloads that same run's artifact,
checks its file types, and signs and pushes from a separate runner. It never runs
build scripts or package lifecycle hooks. Other refs and `pushToDist: false`
still run the build and tests, without publishing. Publication requires the
distribution build, Node unit tests, all-browser Playwright, and visual
comparison to succeed.

The distribution artifact and any build manifest are retained for 30 days so
partial retries can reuse the same build. The consumer validation evidence is
retained for 14 days.

## Advisory npm package validation

Dispatch **Nightly** with `validateDistribution: true` and
`pushToDist: false` for a manual pilot. Once the manual controls pass in
Actions, set the repository variable `NIGHTLY_PACKAGE_VALIDATION` to `true`
to include the lane in scheduled runs.

The build job records and uploads a build manifest when validation is enabled.
Its `metadataBefore` and `metadataAfter` fields identify the same metadata
commit for a staged build.
The validation job downloads the distribution and build manifest by artifact ID,
checks the directory digest, and packs the candidate once. It installs the
candidate and the stable npm control in separate fixtures and runs the consumer
checks. The run summary gives the advisory result and links to evidence. If
recording or uploading the manifest fails, the summary reports validation as
blocked. Check the `nightly_dist` job for the cause. After resolving it, start a
new validation run with distribution publishing disabled. Rerunning the build
and its dependents on a scheduled run can overwrite a newer nightly distribution.

Use a branch or tag pointing to the original source SHA as `REF` to rebuild
the same source. If recovery needs a source change, use the branch or tag
containing the fix.

```sh
gh workflow run nightly.yml --ref "$REF" -f validateDistribution=true -f pushToDist=false
```

For a same-source rebuild, confirm the new run's head SHA matches the original.
Use the new run's summary, run ID, and attempt for artifact replay. The recovery
artifacts are evidence for the new run.

## Advisory chart SBOM analysis

A manual Core validation dispatch skips Visual Review publication.
The same opt-in captures the Core, Stock, Maps and Gantt download ZIPs from the
Nightly build. Each product uses the shared `highcharts` npm candidate. The ZIP handoff records the build attempt, the ZIP filename
version, the staged npm version and the SHA-256 digests of the ZIP and build
manifest. Partial retries can reuse a ZIP from an earlier build attempt.

Open **Analyze nightly chart SBOM evidence** for each product’s result. A missing
product ZIP leaves reports for the other products available. The job reads the ZIP and the exact packed npm candidate
by artifact ID. It can use the packed candidate after a browser check fails.
The ZIP capture and analysis are advisory, and ZIP evidence and SBOM reports
are retained for 30 days. The npm validation evidence is retained for 14 days.

To replay, download the validation artifact and the ZIP evidence artifact
from the producing run. Select the `candidate` directory inside the former.
Use the workflow run's head SHA and run ID. The candidate directory's
`provenance.json` records the candidate attempt, and the validation
artifact's `SHA256SUMS` lists the digest for that directory's tarball.
The ZIP's `handoff.json` identifies its producing build attempt. With the repository dependencies installed, run:

```sh
node tools/sbom/core.mjs \
  --candidate "$CANDIDATE_DIR" --zip "$ZIP_DIR/core.zip" \
  --require-bundle --handoff "$ZIP_DIR/handoff.json" --source-sha "$SOURCE_SHA" \
  --run-id "$RUN_ID" --attempt "$CANDIDATE_ATTEMPT" \
  --candidate-sha256 "$CANDIDATE_SHA256" --output "$NEW_REPORT_DIR"
```

For Stock, Maps or Gantt, add the corresponding `--product` option, for example
`--product stock`.
In the downloaded `nightly-core-zip-ATTEMPT` artifact, use the corresponding
subdirectory, for example `stock/stock.zip` and `stock/handoff.json`.
The job uploads a separate `nightly-PRODUCT-sbom-ATTEMPT` report for each
successful pair. The product entry must match byte for byte across channels.

`npm.cdx.json` and `zip.cdx.json` describe the two artifacts.
`index.json` records their digests, BOM digests, npm file hashes,
declared peer ranges and coverage notes. Both inventories are partial.
The ZIP reader identifies the two known PDF vendor bundles and their
verified embedded packages by file digest. Missing or changed vendor files
are identified in the notes. Other bundled code still needs build evidence.
Earlier runs without the ZIP handoff support npm verification alone and
cannot produce a paired report with this command.

### Module evidence for chart entry points

Each ZIP handoff records the SWC version and SHA-256 of the product’s
minified entry, its `.src.js` source, and its `.js.map` source map.
The four entries are `highcharts.js` (Core), `highstock.js` (Stock),
`highmaps.js` (Maps) and `highcharts-gantt.js` (Gantt).

The ZIP retains all three inputs under `code/`. The reader checks the
source and minified entry against the shared npm tarball, then reruns the
same minifier and release text replacements. The replay must reproduce both
the shipped JavaScript and the source map byte for byte. A stale entry or
map blocks that product’s report pair. Other products are checked
independently. To replay an older handoff without module evidence, omit
`--require-bundle`.

Look up the entry digest in the product’s `index.json` under
`bundleEvidence.entrySha256`. Earlier Core reports use `coreBundle.entrySha256`.
The module records identify packed ESM paths, their npm member hashes, and
attributed bytes in the minified entry. The reader counts same-line spans
between map points that agree on a Webpack module and reconciles those
coordinates with the release text replacements. It reports wrapper code,
ambiguous spans and other uncovered bytes as `unattributedBytes`.
Each Nightly pair records occurrences at its own entry path, for example
`highstock.js` in the npm package and `code/highstock.js` in the Stock ZIP.
Attribution covers this entry only. Identifying copied third-party code
inside a module still requires separate supplier evidence.

### Updating the PDF vendor evidence

The ZIP reader uses [pinned file and package digests](../../tools/sbom/core-zip-vendor.json).
To review an update, verify the registry SHA-512 of each supplier tarball.
Compare each ZIP member with the supplier’s corresponding UMD file under
`package/dist/`: the ZIP’s `.src.js` matches `.umd.js` and its `.js`
matches `.umd.min.js`. Inspect the adjacent source map for **each** UMD file.
For embedded packages, require generated mapping segments and compare the
mapped source contents with the package tarball at the version resolved by
the supplier’s release lock. Recheck the license and dependency edges before
updating the evidence. An unmatched file stays in the report’s coverage notes.

The current evidence uses [jsPDF 4.2.1](https://registry.npmjs.org/jspdf/4.2.1)
and its [release lock](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/package-lock.json),
and [svg2pdf.js 2.7.0](https://registry.npmjs.org/svg2pdf.js/2.7.0)
and its [release lock](https://github.com/yWorks/svg2pdf.js/blob/886439cd56a4de05db4e92d2afc264e51b1d6a16/package-lock.json).

For the Core, Stock, Maps and Gantt 13.1.1 ZIPs, the reader checks each
archive's jsPDF files against their respective supplier maps from the
locked jsPDF installation. For both
[FileSaver.js](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/libs/FileSaver.js)
and the [omggif decoder](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/libs/omggif.js),
an occurrence requires a matching shipped file, a matching supplier map and
generated spans tied to that component's pinned source.
Both components identify the MIT-licensed copy by its source hash and jsPDF
revision. Their upstream versions are unknown.

For Core, Stock, Maps and Gantt 13.1.1, the same checks identify jsPDF's JavaScript
[WebP decoder](https://github.com/parallax/jsPDF/blob/4562ce8aa35bd5ecd98cd5e262e3da2af96476f6/src/libs/WebPDecoder.js)
in each UMD file. Its source carries WebM licensing terms, the WebM
additional IP rights grant, and an MIT notice for the RIFF parser.
The SBOM identifies this copy by source hash and jsPDF revision.

In the same four 13.1.1 ZIPs, the reader also checks eleven zlib port
regions in the pako source embedded in each jsPDF file. Each verified
occurrence is recorded under `pako@2.1.0`.

Published Core 13.1.1 reports also cover the copied JPEGEncoder, rgbcolor,
md5, RC4, and bidiEngine sources. Each source is checked independently.
The report carries the license wording available for that source.

The published Core reader hashes every regular member of the npm tarball and
ZIP. For each chart source map in the ZIP it replays the release minifier
on the matching unminified member, using module mode for ESM bundles.
The npm report reuses mapped evidence only for matching entry, source and
packed module digests. The index records entries without attributable spans.
For the shared npm package, 48 other entries use source maps from the
Stock, Maps and Gantt 13.1.1 ZIPs. To update these pins, compare each
packed entry and its unminified counterpart with the corresponding
`code/` members of the matching ZIP, then take SHA-256 of its
`.js.map` member. The reader accepts a module occurrence only when
the packed source replays the packed minified bytes and the pinned map.
The ZIP report identifies the eight example fonts by the hashes of their
shipped bytes. The original OpenType name tables at the release revision
supply their versions. Decoding and re-encoding the original binaries as
UTF-8 reproduces the damaged files in the ZIP.

The [file provenance audit](../../tools/sbom/core-provenance.md) and
[PDF replay instructions](../../tools/sbom/core-zip-replay.md) describe how
to reproduce the source comparisons and supplier evidence.

## Published product SBOMs

Run **Published product SBOMs** to inventory releases already available to
customers. Pull requests changing the reader or its workflow also run the full
portfolio check. The workflow reads the npm registry and official download
ZIPs. It needs only read access and uploads its reports for 30 days. Locally,
install the repository dependencies and choose a fresh output directory.

```sh
node tools/sbom/published.mjs --output reports
node tools/sbom/published.mjs --product dashboards --version 4.2.3 --output dashboards-report
gh workflow run published-sbom.yml --ref "$REF" -f product=all
gh workflow run published-sbom.yml --ref "$REF" -f product=core -f version=13.1.1
gh workflow run published-sbom.yml --ref "$REF" -f product=grid-lite -f version=3.2.0
gh workflow run published-sbom.yml --ref "$REF" -f product=grid-pro -f version=3.2.0
gh workflow run published-sbom.yml --ref "$REF" -f product=dashboards -f version=4.2.3
```

The default covers Core, Stock, Maps, Gantt, Dashboards, Grid Lite, Grid Pro,
React and both Grid React wrappers. Select `react-legacy` explicitly for
`highcharts-react-official`. Each npm package resolves once to an exact version.
The report verifies its registry SHA-512 and inventories every packed file.
For each versioned ZIP, the reader checks the publisher's `.zip.sha512`
against the downloaded bytes and exact filename. It also checks any
`zipSha512` in `products.json` that names the same versioned ZIP URL.
The ZIP artifact's `publisherChecksum` in `index.json` records the outcome.
A sidecar returning HTTP 403 or 404 is recorded as unavailable, so historical
releases can still be inventoried. A malformed or conflicting checksum fails
verification for that product.

Chart products share one npm report and have four distinct ZIP reports.
Dashboards and Grid compare shipped ZIP code against npm by path and digest.
Replaying each published chart map provides module evidence for that ZIP
and adds the corresponding entry occurrences to the shared npm report. Older releases
with unavailable inputs or a different compiler output record that coverage
gap. The three current React wrappers have npm reports. Declared peer ranges and
their optionality appear alongside manifest dependency and optional dependency
ranges. These ranges describe what npm may install.

Open `index.json` for source URLs, measured hashes, file inventories, coverage
notes and links to each CycloneDX 1.6 report. Each npm tarball and each Grid
or Dashboards ZIP has a full member index. Chart ZIPs identify the matched
entry and known vendor files. If a product fails verification,
the command exits unsuccessfully and records the error alongside the evidence
it could verify. Component inventories are partial. These reports describe
published bytes. Same-build candidate evidence currently covers the four chart
products through Nightly.

For Grid Lite and Grid Pro 3.2.0 and Dashboards 4.2.3, the reader replays the
minifier on the shipped `.src.js` file for the main entry. The minified entry
(`grid-lite.js`, `grid-pro.js`, or `dashboards.js`) and its map must both
match byte for byte. Dashboards independently replays `modules/layout.js`
and `modules/math-modifier.js` against their own source maps.
Each artifact's `bundleEvidence` in `index.json` lists packed modules with
verified spans, their hashes, and the attributed and unattributed byte totals.
Dashboards records each additional entry's totals under its npm-relative path
in `additionalBundleEvidence`. A module used by multiple bundles has one
CycloneDX component with an occurrence for each verified bundle.
The ZIP report credits a module when the ZIP's `code/` directory contains
matching copies of the replay inputs and the packed module.

## Grid Lite pilot

Dispatch **Nightly** with `validateGridLite: true` and `pushToDist: false`.
Run it again with `gridLiteMissingCss: true` to test the missing-stylesheet
diagnostic. The pilot runs alongside the existing Nightly jobs and skips
publication to Visual Review. The Grid Lite job builds and packs Grid Lite
using release metadata from a pinned
`grid-lite-dist` commit. Both the candidate and stable consumers check vanilla
Grid Lite, a React-driven data update using the same pinned
`@highcharts/grid-lite-react` release, and a separate JSX
Data/Column/Pagination case that renders a `Fruit` header and pages from two
fruits to the third. Open **Validate nightly Grid Lite npm
package** for the stable and candidate outcomes and the evidence link.

```sh
gh workflow run nightly.yml --ref "$REF" -f validateGridLite=true -f pushToDist=false
gh workflow run nightly.yml --ref "$REF" -f validateGridLite=true -f pushToDist=false -f gridLiteMissingCss=true
node tools/nightly-package-validation-prototype/replay.mjs "$RUN_ID" "$ATTEMPT" --package grid-lite
```

Confirm that the genuine candidate passes and that the synthetic candidate
fails at bundling on `@highcharts/grid-lite/css/grid-lite.css` while stable
passes. Replay the synthetic failure from a retained Actions attempt before
enabling scheduled Grid Lite validation. See the
[replay prerequisites](../../tools/nightly-package-validation-prototype/README.md#replay-a-nightly-attempt).

## Grid Pro pilot

The [Grid Pro package check](grid-pro-package-check.yml) runs automatically on
pull requests that change its fixture, shared validation code, or covered Grid
source and packaging paths. It builds the PR merge revision and packs Grid Pro
with the same release metadata and consumer fixture as Nightly. In the job
summary, compare the stable and candidate results. Both must reach Chromium,
where the fixture edits a quantity and reads the new number from the source
DataTable. The evidence artifact contains the tarball, locks, and diagnostics.

Dispatch **Nightly** on the branch under test with `validateGridPro: true`
for the genuine candidate or `gridProMissingCss: true` for a synthetic
candidate with the stylesheet removed. Either input starts Grid Pro validation
and skips publication to Visual Review and `highcharts-dist`. The job packs
Grid Pro with pinned release metadata and tests numeric cell editing in isolated
stable and candidate consumers. Open **Validate nightly Grid Pro npm package**
for the results and evidence.

```sh
gh workflow run nightly.yml --ref "$REF" -f validateGridPro=true
gh workflow run nightly.yml --ref "$REF" -f gridProMissingCss=true
node tools/nightly-package-validation-prototype/replay.mjs "$RUN_ID" "$ATTEMPT" --package grid-pro
```

The missing-stylesheet pilot should pass on stable and fail at bundling on
`@highcharts/grid-pro/css/grid-pro.css` for the candidate.

## Publication setup

Before merging, configure the `nightly-dist` GitHub environment:

- Allow only the `master` **branch** under selected deployment branches and tags;
  do not allow tags or arbitrary protected branches.
- Set `NIGHTLY_DIST_TOKEN` to a dedicated bot token with contents write access to
  `highcharts/highcharts-dist` only.
- Set `DIST_SSH_SIGNING_KEY_BASE64` to the base64 private SSH signing key
  whose public key is registered on `highsoft-bot`.
- Remove `highcharts-dist` write access from `PR_COMMENT_TOKEN`, which other
  workflows still use for comments. Revoke any old token retaining that access.
- After migration, remove repository/organization copies of
  `DIST_SSH_SIGNING_KEY_BASE64` and `NIGHTLY_DIST_TOKEN`.

The environment policy is required: a branch writer could change the workflow
and remove its YAML ref check. Publication secrets must therefore be available
only through the master-restricted environment, never as repository secrets.

Validate with `actionlint .github/workflows/nightly.yml` and
`node --test tools/gulptasks-tests/nightly-dist.test.mjs`. After merging and
configuring the environment, check one scheduled or master-dispatched run for a
verified, fast-forward commit on `highcharts-dist/nightly`.
