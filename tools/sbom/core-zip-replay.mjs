/*
 * Copyright (C) Highsoft AS
 */

// Maintainer-only verification of the generated PDF vendor evidence pins.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { parse } from 'acorn';
import { decode } from '@jridgewell/sourcemap-codec';
import { inspectNpmTar } from './npm-archive.mjs';
import { inspectZip } from './zip-archive.mjs';
import vendor from './core-zip-vendor.json' with { type: 'json' };

const { copiedJsPdf, copiedSvg2Pdf, generatedJsPdfHelpers } = vendor;
const usage = `Usage: node tools/sbom/core-zip-replay.mjs --zip CORE_ZIP --inputs DIRECTORY
       [--jspdf-rebuild SUPPLIER_CHECKOUT]
       [--svg2pdf-rebuild SUPPLIER_CHECKOUT]
       [--path-arc-utils PATH_ARC_UTILS_AS]
       [--fflate-bit-reversal STACK_EXCHANGE_REVISION_JSON]
Input filenames:
  jspdf.tgz, svg2pdf.tgz, babel-helpers.tgz, terser-5.43.1.tgz, terser-5.33.0.tgz,
  typescript-5.6.2.tgz, jspdf-lock.json, svg2pdf-lock.json, rgbcolor.ts.
Use the supplier revisions and package identities in core-zip-vendor.json.
This verifier uses only local inputs. It runs Terser and TypeScript code only
from the exact package tarballs verified by SHA-512 against the supplier locks.`;
const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest('hex');
const sha256 = bytes => hash('sha256', bytes);

function* nodes(node) {
    yield node;
    for (const value of Object.values(node)) {
        if (value?.type) {
            yield* nodes(value);
        } else if (Array.isArray(value)) {
            for (const child of value) {
                if (child?.type) {
                    yield* nodes(child);
                }
            }
        }
    }
}

function canonical(node, dependencies = []) {
    return JSON.parse(JSON.stringify(node, (key, value) => {
        if (['start', 'end', 'raw'].includes(key)) {
            return undefined;
        }
        return key === 'name' && dependencies.includes(value) ? '_' + value : value;
    }));
}

function normalize(code) {
    // Remove the Rollup license banner and map link added around minification.
    return code.replace(/^\/\*[\s\S]*?\*\/\s*/u, '')
        .replace(/\s*\/\/# sourceMappingURL=[^\n]+\s*$/u, '').trim();
}

function countSpans(mappings, identify) {
    const counts = new Map();
    for (const line of decode(mappings)) {
        for (let i = 1; i < line.length; ++i) {
            const previous = line[i - 1];
            const point = line[i];
            const source = identify(previous);
            if (source !== undefined && source === identify(point) && point[0] > previous[0]) {
                counts.set(source, (counts.get(source) ?? 0) + 1);
            }
        }
    }
    return counts;
}

function sourceLines(text, [first, last]) {
    return text.split('\n').slice(first - 1, last).join('\n');
}

async function verifyPathArcUtils(filename, builds) {
    const { sourcePath, sourceSha256, sourceRegions, originReferences } = copiedJsPdf.sources.pathArcUtils;
    const original = await readFile(filename);
    assert.equal(sha256(original), originReferences[0].hashes[0].content, 'PathArcUtils ActionScript SHA-256 differs.');
    function actionScript(range) {
        return parse(sourceLines(original.toString('utf8'), range)
            .replace(/(?:public|private) static /gu, '')
            .replace(/:(?:Number|Array|Object)\b/gu, '')
            .replace(/\bconst\b/gu, 'var'), { ecmaVersion: 'latest' }).body[0];
    }
    const originalSmallArc = actionScript([229, 267]);
    const originalArc = actionScript([191, 216]);
    const originalLoop = originalArc.body.body.find(node => node.type === 'ForStatement');
    for (const { map } of builds) {
        const index = map.sources.indexOf(sourcePath);
        const mapped = map.sourcesContent[index];
        assert.equal(sha256(mapped), sourceSha256, sourcePath);
        const [arc, smallArc] = sourceRegions.map(range => parse(sourceLines(mapped, range)
            .replace('createSmallArc.call(this, ', 'createSmallArc('), { ecmaVersion: 'latest' }).body[0].declarations[0].init);
        assert.deepEqual(canonical(smallArc.body), canonical(originalSmallArc.body));
        assert.deepEqual(canonical(arc.body.body[0]), canonical(actionScript([24, 24])));
        const loop = arc.body.body.find(node => node.type === 'ForStatement');
        assert.deepEqual(canonical(loop.test), canonical(originalLoop.test));
        assert.deepEqual(canonical(loop.body.body.slice(-3)), canonical(originalLoop.body.body.slice(-3)));
        assert.deepEqual(canonical(arc.body.body.at(-1)), canonical(originalArc.body.body.at(-1)));
        const regions = countSpans(map.mappings, ([, source, line]) => source === index ?
            sourceRegions.findIndex(([first, last]) => line + 1 >= first && line + 1 <= last) : undefined);
        assert(sourceRegions.every((_, region) => regions.get(region) > 0));
    }
    console.log('Verified original PathArcUtils source and both mapped jsPDF arc adaptations.');
}

export function verifyFflateBitReversal({ items }, builds, evidence = copiedJsPdf.sources.fflateBitReversal) {
    const { originEvidence, sourcePath, sourceSha256, sourceRegionSha256, sourceLines: [first, last] } = evidence;
    const revision = items?.[0];
    assert(items?.length === 1 && revision.post_id === originEvidence.postId &&
        revision.revision_number === originEvidence.revisionNumber && revision.revision_guid === originEvidence.revisionGuid &&
        revision.creation_date === originEvidence.creationDate, 'Unexpected Stack Overflow bit-reversal answer revision.');
    assert(revision.user?.user_id === originEvidence.authorId && revision.user.display_name === originEvidence.author,
        'Unexpected Stack Overflow bit-reversal author.');
    assert.equal(revision.content_license, originEvidence.contentLicense, 'Unexpected Stack Overflow bit-reversal license.');
    assert.equal(sha256(revision.body), originEvidence.bodySha256, 'Stack Overflow bit-reversal revision body SHA-256 differs.');

    // The second code block is the revision's unboxed implementation.
    const code = [...revision.body.matchAll(/<pre><code>([\s\S]*?)<\/code><\/pre>/gu)][1]?.[1];
    assert(code, 'Expected the unboxed bit-reversal example.');
    function shifts(text, mask) {
        const operations = Array.from(text.matchAll(/(0x[\da-f]+)\)\s*(&lt;&lt;|&gt;&gt;|<<|>>)\s*(\d+)/giu),
            ([, value, direction, offset]) => {
                const left = Number(direction === '<<' || direction === '&lt;&lt;');
                return { offset: Number(offset), left, mask: Number(value) & mask };
            });
        assert.equal(operations.length % 2, 0, 'Expected paired bit-reversal shifts.');
        const stages = [];
        for (let i = 0; i < operations.length; i += 2) {
            const [left, right] = operations.slice(i, i + 2).sort((a, b) => b.left - a.left);
            assert(left.left && !right.left && left.offset === right.offset, 'Expected opposing shifts of equal size.');
            stages.push({ offset: left.offset, left: left.mask, right: right.mask });
        }
        return stages;
    }
    const upstream = shifts(code, 0xffff);
    assert.deepEqual(upstream.map(({ offset }) => offset), [1, 2, 4, 8, 16],
        'Expected five mask-and-shift pairs in the cited 32-bit implementation.');
    const expected = upstream.slice(0, 4);
    return builds.map(({ map, location }) => {
        const index = map.sources.indexOf(sourcePath);
        const mapped = map.sourcesContent[index];
        assert(index >= 0 && typeof mapped === 'string' && sha256(mapped) === sourceSha256,
            'Mapped fflate bit-reversal source SHA-256 differs.');
        const region = sourceLines(mapped, [first, last]) + '\n';
        assert.equal(sha256(region), sourceRegionSha256, 'Mapped fflate bit-reversal region SHA-256 differs.');
        assert.deepEqual(shifts(region, 0xffff), expected, 'The four 16-bit mask-and-shift stages differ.');
        assert(/\)\s*>>\s*1\s*;\s*$/u.test(region), 'Expected the final shift for fflate’s 15-bit table.');
        const spans = countSpans(map.mappings, ([, source, line]) =>
            source === index && line + 1 >= first && line + 1 <= last ? index : undefined).get(index);
        assert(spans > 0, 'The mapped fflate bit-reversal region has no generated spans.');
        return { location, spans };
    });
}

async function readPackage(inputs, filename, { name, version, sha512 }, entryPaths) {
    const bytes = await readFile(join(inputs, filename));
    assert.equal(hash('sha512', bytes), sha512, `Unexpected package digest for ${filename}`);
    const { manifest, entryText } = await inspectNpmTar(bytes, { entryPaths });
    assert.equal(manifest.name, name);
    assert.equal(manifest.version, version);
    for (const path of entryPaths) {
        assert(entryText.has(path), `Missing ${path} in ${filename}`);
    }
    return entryText;
}

async function readSupplier(inputs, filename, supplier, digests) {
    const [name, version] = supplier.package.split('@');
    const variants = Object.entries(supplier.files);
    const files = variants.flatMap(([, { supplierFile }]) =>
        ['dist/' + supplierFile, 'dist/' + supplierFile + '.map']);
    const entries = await readPackage(inputs, filename, { name, version, ...vendor.packages[supplier.package] }, files);
    return variants.map(([location, evidence]) => {
        const path = 'dist/' + evidence.supplierFile;
        const code = entries.get(path);
        const mapBytes = entries.get(path + '.map');
        assert.equal(sha256(code), vendor.files[location].sha256, location);
        assert.equal(sha256(code), digests.get(location), location);
        if (evidence.sha256) {
            assert.equal(sha256(code), evidence.sha256, location);
        }
        assert.equal(sha256(mapBytes), evidence.mapSha256, path);
        return { code, map: JSON.parse(mapBytes), evidence, location };
    });
}

async function loadCompiler(inputs, temp, info, member) {
    const filename = info.name + '-' + info.version;
    const entries = await readPackage(inputs, filename + '.tgz', info, [member]);
    const module = join(temp, filename + '.cjs');
    await writeFile(module, entries.get(member), { flag: 'wx' });
    return createRequire(import.meta.url)(module);
}

function verifyCompilerLock(lock, path, info) {
    const entry = lock.packages[path];
    assert.equal(entry.version, info.version, path);
    assert.equal(entry.integrity, 'sha512-' + Buffer.from(info.sha512, 'hex').toString('base64'), path);
}

async function verifyBabel(inputs, temp, lock, [source, minified]) {
    const evidence = generatedJsPdfHelpers;
    const { replay } = evidence;
    assert.equal(sha256(source.code), evidence.files['code/lib/jspdf.src.js']);
    assert.equal(sha256(minified.code), evidence.files['code/lib/jspdf.js']);
    const terserInfo = { name: 'terser', version: replay.terserVersion, sha512: replay.terserSha512 };
    verifyCompilerLock(lock, 'node_modules/@babel/helpers', evidence);
    verifyCompilerLock(lock, 'node_modules/@rollup/plugin-terser/node_modules/terser', terserInfo);
    const entries = await readPackage(inputs, 'babel-helpers.tgz', evidence, [evidence.definitionPath]);
    const definitions = entries.get(evidence.definitionPath);
    assert.equal(sha256(definitions), evidence.definitionSha256);
    const definitionsAst = [...nodes(parse(definitions, { ecmaVersion: 'latest' }))];
    const shippedAst = [...nodes(parse(source.code, { ecmaVersion: 'latest' }))];
    const ranges = evidence.helpers.map(helper => {
        const { name } = helper;
        const definition = definitionsAst.find(node => node.type === 'Property' &&
            node.key.name === name.slice(1) && node.value?.callee?.name === 'helper');
        const [, code, metadata] = definition.value.arguments;
        const dependencies = metadata.properties.find(property => property.key.name === 'dependencies')
            ?.value.properties.map(property => property.key.name) ?? [];
        const shipped = shippedAst.find(node => node.type === 'FunctionDeclaration' && node.id.name === name);
        assert.equal(sha256(source.code.slice(shipped.start, shipped.end)), helper.sha256, name);
        assert.deepEqual(canonical(shipped), canonical(parse(code.value, { ecmaVersion: 'latest' }).body[0], dependencies));
        return { ...helper, start: shipped.start, end: shipped.end };
    });
    const terser = await loadCompiler(inputs, temp, terserInfo, 'dist/bundle.min.js');
    const normalizedSource = normalize(source.code);
    const result = await terser.minify({ 'jspdf.umd.js': normalizedSource }, {
        ecma: 2023, module: true, compress: { ecma: 2023, passes: 2 }, mangle: { safari10: true },
        sourceMap: { asObject: true, includeSources: true }
    });
    assert.equal(result.code, normalize(minified.code), 'jsPDF minified replay differs.');
    assert.equal(sha256(result.code), replay.normalizedSha256);
    assert.equal(result.map.sourcesContent[0], normalizedSource);
    const sourceOffset = source.code.indexOf(normalizedSource);
    const lineStarts = [0, ...Array.from(normalizedSource.matchAll(/\n/gu), match => match.index + 1)];
    const counts = countSpans(result.map.mappings, ([, sourceIndex, line, column]) => {
        if (sourceIndex === 0) {
            const offset = sourceOffset + lineStarts[line] + column;
            return ranges.find(range => offset >= range.start && offset < range.end)?.name;
        }
    });
    for (const helper of ranges) {
        assert(helper.minifiedSpans > 0);
        assert.equal(counts.get(helper.name), helper.minifiedSpans, helper.name);
    }
    console.log(`Verified ${ranges.length} Babel helper ASTs and ${[...counts.values()].reduce((a, b) => a + b, 0)} minified spans.`);
}

async function verifySvg2Pdf(inputs, temp, lock, [unminified, minified]) {
    const { source, replay } = copiedSvg2Pdf;
    const tsInfo = { name: 'typescript', version: replay.typescriptVersion, sha512: replay.typescriptSha512 };
    const terserInfo = { name: 'terser', version: replay.terserVersion, sha512: replay.terserSha512 };
    verifyCompilerLock(lock, 'node_modules/typescript', tsInfo);
    verifyCompilerLock(lock, 'node_modules/terser', terserInfo);
    const sourceText = await readFile(join(inputs, 'rgbcolor.ts'), 'utf8');
    assert.equal(sha256(sourceText), source.sourceSha256);
    const ts = await loadCompiler(inputs, temp, tsInfo, 'lib/typescript.js');
    const { outputText } = ts.transpileModule(sourceText, {
        compilerOptions: { target: ts.ScriptTarget.ES5, module: ts.ModuleKind.ES2015, sourceMap: true }
    });
    const parsed = code => parse(code, { ecmaVersion: 'latest', sourceType: 'module' });
    const rgbcolor = ast => [...nodes(ast)].find(node =>
        node.type === 'VariableDeclaration' && node.declarations[0]?.id?.name === 'RGBColor');
    const shipped = rgbcolor(parsed(unminified.code));
    assert.deepEqual(canonical(shipped), canonical(rgbcolor(parsed(outputText))));
    assert.equal(sha256(JSON.stringify(canonical(shipped))), replay.generatedAstSha256);
    assert.equal(sha256(unminified.code.slice(shipped.start, shipped.end)), replay.generatedTextSha256);
    const terser = await loadCompiler(inputs, temp, terserInfo, 'dist/bundle.min.js');
    const result = await terser.minify(normalize(unminified.code), {});
    assert.equal(result.code, normalize(minified.code), 'svg2pdf minified replay differs.');
    assert.equal(sha256(result.code), replay.normalizedSha256);
    for (const { map, evidence } of [unminified, minified]) {
        const index = map.sources.indexOf(source.sourcePath);
        assert(index >= 0 && index === map.sources.lastIndexOf(source.sourcePath) && map.sourcesContent[index] === null);
        assert(evidence.spans > 0);
        assert.equal(countSpans(map.mappings, point => point[1]).get(index), evidence.spans);
    }
    console.log('Verified svg2pdf RGBColor compiler output, minified replay, and both map entries.');
}

async function sourceCohort(directory, map, paths, transformed = {}) {
    return Promise.all(paths.map(async path => {
        const content = await readFile(join(directory, path.slice('../'.length)));
        const mapped = map.sourcesContent[map.sources.indexOf(path)];
        if (typeof mapped === 'string') {
            assert.equal(sha256(mapped), transformed[path] ?? sha256(content), path);
        } else {
            assert.equal(mapped, null, path);
        }
        return [path, sha256(content)];
    }));
}

async function verifySupplierRelease(directory, lock, builds, supplier) {
    const { sourceReplay, lockSha256 } = supplier;
    assert.equal(sha256(await readFile(join(directory, 'package-lock.json'))), lockSha256);
    assert.equal(lock.packages['node_modules/rollup'].version, sourceReplay.rollupVersion);
    for (const [path, digest] of Object.entries(sourceReplay.buildInputSha256)) {
        assert.equal(sha256(await readFile(join(directory, path))), digest, path);
    }
    for (const { map, evidence, location } of builds) {
        const { supplierFile, mapSha256 } = evidence;
        const codePath = join(directory, 'dist', supplierFile);
        const code = await readFile(codePath);
        assert.equal(sha256(code), vendor.files[location].sha256, supplierFile);
        if (sourceReplay.buildTimestamp) {
            assert(code.toString('utf8', 0, 1024).includes(`Built on ${sourceReplay.buildTimestamp}`), supplierFile);
        }
        assert.equal(sha256(await readFile(codePath + '.map')), mapSha256, supplierFile + '.map');
        const sources = map.sources.filter(path => path.startsWith('../src/')).sort();
        const packages = map.sources.filter(path => path.startsWith('../node_modules/')).sort();
        assert.equal(new Set(map.sources).size, sources.length + packages.length);
        assert.equal(sources.length, sourceReplay.sourceCount);
        assert.equal(packages.length, sourceReplay.packageSourceCount);
        assert.equal(countSpans(map.mappings, point => point[1]).size, map.sources.length);
        const cohort = await sourceCohort(directory, map, sources, sourceReplay.transformedSourceSha256);
        assert.equal(sha256(JSON.stringify(cohort)), sourceReplay.sourceCohortSha256, supplierFile);
        if (sourceReplay.packageSourceCohortSha256) {
            const dependencyCohort = await sourceCohort(directory, map, packages);
            assert.equal(sha256(JSON.stringify(dependencyCohort)), sourceReplay.packageSourceCohortSha256, supplierFile);
        }
    }
    console.log(`Verified both complete ${supplier.package} UMD files and maps with ${sourceReplay.sourceCount} source paths ` +
        `and ${sourceReplay.packageSourceCount} embedded package paths each.`);
}

async function run() {
    const { values } = parseArgs({
        options: {
            zip: { type: 'string' },
            inputs: { type: 'string' },
            'jspdf-rebuild': { type: 'string' },
            'svg2pdf-rebuild': { type: 'string' },
            'path-arc-utils': { type: 'string' },
            'fflate-bit-reversal': { type: 'string' },
            help: { type: 'boolean' }
        }
    });
    if (values.help) {
        console.log(usage);
        return;
    }
    assert(values.zip && values.inputs, usage);
    const { inputs } = values;
    async function lock(filename, expected) {
        const bytes = await readFile(join(inputs, filename));
        assert.equal(sha256(bytes), expected, filename);
        return JSON.parse(bytes);
    }
    const { files } = await inspectZip(values.zip, { include: path => Object.hasOwn(vendor.files, path) });
    const digests = new Map(files);
    const temp = await mkdtemp(join(tmpdir(), 'highcharts-supplier-replay-'));
    try {
        // Pinned compiler bundles use the repository's installed dependencies.
        await symlink(fileURLToPath(new URL('../../node_modules/', import.meta.url)), join(temp, 'node_modules'), 'junction');
        const jsPdfLock = await lock('jspdf-lock.json', copiedJsPdf.lockSha256);
        const svg2PdfLock = await lock('svg2pdf-lock.json', copiedSvg2Pdf.lockSha256);
        const jsPdfBuilds = await readSupplier(inputs, 'jspdf.tgz', copiedJsPdf, digests);
        await verifyBabel(inputs, temp, jsPdfLock, jsPdfBuilds);
        if (values['path-arc-utils']) {
            await verifyPathArcUtils(values['path-arc-utils'], jsPdfBuilds);
        }
        if (values['fflate-bit-reversal']) {
            const revision = JSON.parse(await readFile(values['fflate-bit-reversal']));
            const proof = verifyFflateBitReversal(revision, jsPdfBuilds);
            console.log('Verified ZER0’s cited bit-reversal revision and the mapped fflate adaptation:', proof);
        }
        const svg2pdfBuilds = await readSupplier(inputs, 'svg2pdf.tgz', copiedSvg2Pdf, digests);
        await verifySvg2Pdf(inputs, temp, svg2PdfLock, svg2pdfBuilds);
        if (values['jspdf-rebuild']) {
            await verifySupplierRelease(values['jspdf-rebuild'], jsPdfLock, jsPdfBuilds, copiedJsPdf);
        }
        if (values['svg2pdf-rebuild']) {
            await verifySupplierRelease(values['svg2pdf-rebuild'], svg2PdfLock, svg2pdfBuilds, copiedSvg2Pdf);
        }
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    run().catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
}
