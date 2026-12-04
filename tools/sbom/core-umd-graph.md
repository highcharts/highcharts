# Core UMD wrapper dependencies

The published Core 13.1.1 reports read the leading Webpack UMD bridge of each
shipped non-ESM chart JavaScript file during the archive scan. Each observation
uses the SHA-256 of the entire member. The reader inspects the source and
minified members separately, then compares their observed loader bindings.

| Verified wrapper evidence | Core npm | Core ZIP |
| --- | ---: | ---: |
| JavaScript files | 288 | 479 |
| Matching source and minified pairs | 144 | 239 |
| Files with an AMD dependency | 276 | 462 |
| Direct CommonJS require specifiers | 0 | 0 |

The npm tally includes 48 UMD pairs absent from the Core ZIP that have source
map evidence from sibling product ZIPs. The Core ZIP tally includes ES5 chart
pairs and the standalone ES5 polyfills wrapper.

`umdDependencyEvidence.entries` records each observed AMD module registration
and its literal dependency list. It also lists the paths passed to the factory
in each non-AMD branch. Extension wrappers obtain `_Highcharts` from the root
in CommonJS and exports-only environments and `Highcharts` in the browser
branch. Those properties depend on the runtime environment, so they carry no
shipped-file selection.

The CycloneDX dependency graph links extension files to the optional AMD
module identifier `highcharts/highcharts`. The provider candidates appear
under `umdDependencyEvidence.amdModules` and on the AMD component. Each
candidate registers that name in the same archive and layout. The consumer's
AMD loader chooses its provider, so the graph preserves the conditional
identifier edge and carries the candidates as evidence.

Use the [published reader](published.mjs) with `--product core --version 13.1.1`
to regenerate the reports, then compare the observed entry paths and SHA-256
digests with the separate file indexes. This is evidence for the UMD bridge.
Product composition remains partial.
