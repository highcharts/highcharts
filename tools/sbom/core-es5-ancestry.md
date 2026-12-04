# Structural ancestry of Core 13.1.1 ES5 chart bundles

The [release Webpack rebuild](core-webpack-provenance.md) uses the tagged
source at `81b13135ebaf3a2bedc9383b7f4aa84bde77eda6`. The maintainer check
compares those rebuilt bundles with all 143 unminified chart bundles in the
Core 13.1.1 ZIP. It reports the weakest condition needed for each match.

| Comparison result | Source bundles |
| --- | ---: |
| Byte-identical | 10 |
| AST matches after ignoring formatting | 24 |
| AST matches after accepting a pinned TypeScript helper variant | 72 |
| AST matches after also allowing string construction lowering | 34 |
| AST matches with the explicit popup icon discrepancy | 3 |

Run the check from the current tooling checkout with the original ZIP and
the `code/` directory of the independent rebuild. Use SWC 1.16.1 from the
tooling checkout's dependencies.

```sh
node tools/sbom/core-es5-ancestry.mjs /path/to/Highcharts-13.1.1.zip /path/to/rebuild/code
```

The check verifies the exact release ZIP SHA-256 and reports the source and
rebuilt file SHA-256, normalized AST SHA-256, helper substitutions, and
discrepancy offsets. It exits nonzero for unexplained differences or an
unexpected number of popup icon discrepancies. The standalone
`code/es5/polyfills.js` has separate byte-identical provenance.

The AST comparison discards only source positions, parser context numbers,
and parentheses already represented by AST nesting. Literal tokens,
identifier names, field names, statements, and operands remain in the
comparison. The helper rule matches a whole initializer AST against two
pinned compiler outputs and preserves the declaration binding. Exactly 100
bundles substitute the older template for the unaliased `__extends`
initializer. This identifies the helper body, while the release compiler
and stage that introduced the older template remain unverified.

The string construction rule recognizes `+` chains and `.concat()` calls
with a known string receiver. It keeps every string fragment and operand
in order and preserves untyped or numeric addition as a separate
operation. A `+` expression and a `.concat()` call can have different
coercion and evaluation behavior. This check establishes bounded structural
ancestry, with byte reproduction tracked by the separate replay cohorts.

### Verify the compiler templates

Use the npm tarballs for TypeScript 5.9.3 and TypeScript 3.9.10. Verify their
SHA-512 before extracting them.

| TypeScript | Tarball SHA-512 | Emitted initializer AST SHA-256 |
| --- | --- | --- |
| 5.9.3 | `8e5d6f6733c38a72ebf5e52ddc9feded5e8580d130f508ef04f772b33f4a7d00c3e357d0ac2d98e2f290762694a454f86d795bd511e12e9a7cc2d9ba3394e04b` | `1a563fdcaf269aadb0ed709775635e36b1e7b0296cfe573fd481022bf910b2e5` |
| 3.9.10 | `c3a7c8c5513f1f53e42ca7023ec16a284ecabfb414c2153ca9063632e7995d6c7970f65dc05ba92e028adef9ed70af7c06d34766d005e0b03fca5d9aee4f11e9` | `4d0ff7ce2a1f6a99c6bc0436b62484aa598972f226bf4944722904370ebcdb28` |

```sh
TS59=/path/to/5.9.3/package/lib/typescript.js TS39=/path/to/3.9.10/package/lib/typescript.js node --input-type=module <<'EOF'
import { createRequire } from 'node:module';
import { compilerExtendsAstSha256 } from './tools/sbom/core-es5-ancestry.mjs';

const require = createRequire(import.meta.url);
for (const path of [process.env.TS59, process.env.TS39]) {
    const ts = require(path);
    const emitted = ts.transpileModule('class Parent {} class Child extends Parent {}', {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES5 }
    }).outputText;
    console.log(ts.version, compilerExtendsAstSha256(emitted));
}
EOF
```

The reference function applies the observed Webpack `this` to `undefined`
substitution and hashes the complete initializer AST. The newer version
checks the base constructor and calls `Object.prototype.hasOwnProperty`.
The older version uses the object's own `hasOwnProperty` and omits the
constructor check. Both remain separately identifiable.

### Exact popup icon difference

The source in `ts/Shared/BaseFormUtils.ts` emits this assignment in the
independent rebuild.

```js
iconString = "url(\"".concat(iconsURL).concat(iconName, "\")");
```

The shipped suffix ends with a quote and omits the closing CSS parenthesis.
The same identifier operands appear in the same order.

```js
iconString = "url(\"".concat(iconsURL + iconName + "\"");
```

The rule accepts one exact assignment of each form only at these three
archive paths.

- `code/es5/modules/annotations.src.js`
- `code/es5/modules/annotations-advanced.src.js`
- `code/es5/modules/stock-tools.src.js`

This records the release source discrepancy explicitly. It leaves the
published file hashes and byte-reproduction counts intact. The corresponding
minified code and maps retain their independent shipped-source SWC evidence
in the published report.

## Published file evidence

The published reader verifies two ZIP-only SHA-256 cohorts against the
shipped source paths and hashes from this comparison.

- `webpack-es5-structural-ancestry` covers the 130 source bundles that
  match structurally with formatting, helper or string construction
  differences.
- `webpack-es5-icon-discrepancy` covers the three exact shipped source
  files with the popup icon discrepancy.

The ten byte-identical source bundles remain in the separate
`webpack-es5-sources` cohort. The structural cohorts contain only
unminified source bundles. Their CycloneDX VCS references describe the
structural comparison and preserve the separately verified byte evidence.
