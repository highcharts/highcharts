Highcharts JS is a JavaScript charting library based on SVG and some canvas/WebGL.

* Official website: [www.highcharts.com](http://www.highcharts.com)
* Download page: [www.highcharts.com/download](http://www.highcharts.com/download)
* Licensing: [shop.highcharts.com](https://shop.highcharts.com/)
* Support: [www.highcharts.com/support](http://www.highcharts.com/support)
* [Contributing](CONTRIBUTING.md)
* [Repo guidelines](repo-guidelines.md)

Highcharts is a [source available](https://en.wikipedia.org/wiki/Source-available_software) product. Please refer to [shop.highcharts.com](https://shop.highcharts.com/) for details on licensing.

## Installing and using Highcharts
This is the *working repo* for Highcharts code. If you simply want to include Highcharts into a project, use the [distribution package](https://www.npmjs.com/package/highcharts) instead, or read the [download page](http://www.highcharts.com/download).

Please note that there are several ways to use Highcharts. For general installation instructions, see [the docs](http://www.highcharts.com/docs/getting-started/installation).

### Use our CDN
Instead of downloading, you can use our CDN to access files directly. See [code.highcharts.com](https://code.highcharts.com) for details.

```
<script src="https://code.highcharts.com/highcharts.js"></script>
```

### Install from npm
See [npm documentation](https://docs.npmjs.com/) on how to get started with npm.
```
npm install --save highcharts
```

### ES6 modules, AMD, CommonJS and others
For other ways to use Highcharts in your projects, please refer to our [installation docs](http://www.highcharts.com/docs/getting-started/installation).

### Native iOS integration
For native iOS apps, Highcharts is commonly used through the
[highcharts/highcharts-ios](https://github.com/highcharts/highcharts-ios)
wrapper, which is currently community-maintained.

## Create your own custom build of Highcharts
To reduce file size, or combine modules into one file to reduce latency, you may
want to create your own build of the Highcharts modules. See [Creating custom
Highcharts files](https://www.highcharts.com/docs/getting-started/how-to-create-custom-highcharts-packages)
for more information.

## Build and debug
If you want to do modifications to Highcharts or fix issues, you may build your own files. Highcharts uses Gulp as the build system. After `npm ci` in the root folder, run `gulp`, which will set up a watch task for the JavaScript and CSS files. Now any changes in the files of the `/js` or `/css` folders will result in new files being built and saved in the `code` folder. Other tasks are also available, like `gulp lint`.

Development expects Node.js 26 (current LTS) and npm 11, as declared in
`devEngines` in `package.json`. Other versions print an `EBADDEVENGINES`
warning. With [nvm](https://github.com/nvm-sh/nvm), run `nvm use` to pick the
version from `.nvmrc`.

Use `npm ci` to install the exact dependency versions from
`package-lock.json`, as CI does. Use `npm install` only when adding, removing
or upgrading dependencies, and commit the updated `package-lock.json`.

```
nvm use
npm ci
gulp
```

### Generate a distribution SBOM

After `npx gulp dist`, run `npx gulp dist-sbom` to write a CycloneDX 1.6
report to `build/dist/highcharts.cdx.json`. To select another staged product,
pass its directory name, for example `npx gulp dist-sbom --product highstock`.

The report lists distribution files with their SHA-256 hashes. It identifies
audited jsPDF and svg2pdf.js bundles from their shipped bytes, including when
the local npm installation has changed. For other vendor files it checks the
installed npm package. The report records embedded packages, copied code and
data, and the files containing each component. When the distribution includes
a compatible jsPDF, the dependency graph links svg2pdf.js to that copy.
Composition is marked incomplete because unaudited bundle contents and
dependencies supplied by the application are outside its coverage.

After upgrading either PDF library, run `npx gulp update-vendor --refresh-pdf-inventory`.
The task copies the vendor files and compares both UMD variants with the
[PDF bundle inventory](tools/gulptasks/lib/pdf-bundle-components.json).
For a changed supplier it reads the installed source maps and looks up the
supplier's release lockfile using npm and GitHub. It writes the proposed
hashes and package evidence under `pendingReview`. Both `npm ci` and
plain `npx gulp update-vendor` leave this inventory unchanged.

Review the entries in `pendingReview.manualReview` against both bundles.
Source maps can identify npm packages but can miss copied code, generated
helpers and embedded data. Check those entries, licenses, and dependency
relationships against the supplier source. Update the audited `components`,
supplier metadata, and hashes together, then remove `pendingReview`.
The SBOM uses only the audited inventory for embedded components.
See the [source audit for jsPDF 4.2.1 and svg2pdf.js 2.7.0](https://github.com/highcharts/highcharts/blob/34010aef4f2e266eb555f01afb553781ef633311/tools/sbom/core-zip-source-audit.md)
for worked examples.

### Node setup for Apple Mx CPU

When running Node natively on ARM64 MacOS, some Node packages like [node-canvas](https://github.com/Automattic/node-canvas#compiling) with integrated compiling might fail. Install additional tools to resolve the problem:

- [Homebrew](https://brew.sh/) and run `brew install pkg-config cairo pango libpng jpeg giflib librsvg pixman`

## Generate API docs
Run in this `highcharts` repository the doc generator with
`npx gulp jsdoc-watch`, which also starts a new server with the generated API
documentation.
