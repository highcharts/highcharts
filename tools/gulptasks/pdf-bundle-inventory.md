# Review a PDF bundle upgrade

After installing a new version of jsPDF or svg2pdf.js, run the following
from the repository root.

```sh
npx gulp update-vendor --refresh-pdf-inventory
git diff -- tools/gulptasks/lib/pdf-bundle-components.json
```

For each changed supplier, the task compares both vendored UMD files with
the installed files. It reads their source maps and uses npm and GitHub to
check package versions against the supplier's release lockfile. The proposal
appears under that supplier's `pendingReview` in the
[PDF bundle inventory](lib/pdf-bundle-components.json). The SBOM continues
to use the audited fields alongside it.

## Example proposal

This excerpt illustrates a hypothetical jsPDF upgrade to 4.2.2 that bundles
iobuffer 5.4.1. The digests and release commit are placeholders.

```json
{
  "pendingReview": {
    "version": "4.2.2",
    "license": "MIT",
    "files": {
      "jspdf.js": "<SHA-256 of the minified UMD file>",
      "jspdf.src.js": "<SHA-256 of the unminified UMD file>"
    },
    "source": "https://github.com/parallax/jsPDF/blob/<release-commit>/package-lock.json",
    "packages": [
      {
        "name": "iobuffer",
        "version": "5.4.1",
        "variants": ["jspdf.js", "jspdf.src.js"],
        "license": "MIT"
      }
    ],
    "manualReview": [
      "Recheck the audited evidence, licenses and relationships for jspdf > fast-png > iobuffer."
    ]
  }
}
```

## Promote the reviewed entries

1. Check each candidate against both bundles, the supplier source and its
   pinned lockfile. In this example, confirm the iobuffer version and license,
   and that fast-png still bundles it. Update the existing child under
   `jspdf.components → fast-png → components`. Its reviewed entry becomes:

   ```json
   {
     "name": "iobuffer",
     "version": "5.4.1",
     "purl": "pkg:npm/iobuffer@5.4.1",
     "license": "MIT"
   }
   ```

2. Resolve each `manualReview` item. Inspect both bundles for copied code,
   generated helpers and embedded data that the maps can miss. For example,
   check jsPDF's generated Babel helpers before changing their audited entry.
   The SBOM applies one component tree to both variants. If a component
   genuinely ships in only one, leave the proposal pending until the inventory
   can represent that difference. The [jsPDF and svg2pdf.js source audit](https://github.com/highcharts/highcharts/blob/34010aef4f2e266eb555f01afb553781ef633311/tools/sbom/core-zip-source-audit.md)
   gives examples of evidence for copied and generated components.

3. In the same edit as the reviewed component changes, update the supplier's
   active `version`, `license`, `source` and both `files` hashes. Reconcile
   `peerDependencies` if they changed. Remove `pendingReview` when the audit
   is complete. The active hashes tell the SBOM which shipped bytes the
   reviewed component tree describes.

4. Run the refresh again. It should report that the audited inventory is
   current if both suppliers are up to date. Run `npx gulp dist` followed
   by `npx gulp dist-sbom`. In `build/dist/highcharts.cdx.json`, check the
   supplier version and the package's file occurrences. For this example,
   confirm that the fast-png dependency record lists `pkg:npm/iobuffer@5.4.1`
   in `dependsOn`.
