/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { decode } from '@jridgewell/sourcemap-codec';

import scriptsMinify from '../libs/scripts-minify.js';
import { isPackagePath } from './npm-archive.mjs';

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

function moduleLines(lines, files, sourceRoot) {
    const digests = new Map(files);
    const modules = new Map();
    const origins = new Array(lines.length);
    const prefix = ';// ' + sourceRoot;
    let start = 0;
    let current;

    for (const [line, text] of lines.entries()) {
        const marker = text.startsWith(';//') || text.startsWith('// EXTERNAL MODULE: ');
        const runtime = text.startsWith('/******/') ||
            text.startsWith('__webpack_exports__ =');
        if (!marker && !runtime) {
            continue;
        }
        if (current) {
            origins.fill(current, start, line);
        }

        // Every marker closes the preceding range, including externals and unknown paths.
        // The final module also needs a closing boundary from the Webpack runtime.
        const path = text.startsWith(prefix) &&
            /^((?:es5\/)?es-modules\/.+\.js)\r?$/u.exec(text.slice(prefix.length))?.[1];
        const packedSha256 = path && isPackagePath(path) && digests.get(path);
        current = undefined;
        if (packedSha256 && /^[a-f0-9]{64}$/u.test(packedSha256)) {
            current = modules.get(path) ?? { path, packedSha256, attributedBytes: 0, rangeCount: 0 };
            modules.set(path, current);
            start = line + 1;
        }
    }
    return { origins, modules };
}

function generatedProjection(raw, shipped) {
    // The shipped map was also rewritten for .src.js names. Use the replayed raw map,
    // and project its generated coordinates across the verified output deletions.
    const deletions = [];
    const license = raw.indexOf('@license ');
    if (license >= 0) {
        deletions.push([license, license + '@license '.length]);
    }
    for (const match of raw.matchAll(/\.src\.js\b/gu)) {
        deletions.push([match.index + 1, match.index + '.src.'.length]);
    }
    deletions.sort(([left], [right]) => left - right);

    let previous = 0;
    const unchanged = [];
    for (const [start, end] of deletions) {
        assert(start >= previous, 'Overlapping SWC output deletions');
        unchanged.push(raw.slice(previous, start));
        previous = end;
    }
    unchanged.push(raw.slice(previous));
    assert(unchanged.join('') === shipped, 'Unexpected SWC output rewrite');

    let next = 0;
    let removed = 0;
    return offset => {
        while (next < deletions.length && offset >= deletions[next][1]) {
            removed += deletions[next][1] - deletions[next][0];
            ++next;
        }
        const inside = next < deletions.length ? Math.max(0, offset - deletions[next][0]) : 0;
        return offset - removed - inside;
    };
}

function splitsSurrogatePair(code, offset) {
    const before = code.charCodeAt(offset - 1);
    const after = code.charCodeAt(offset);
    return before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff;
}

function countMappedBytes(decoded, source, originAt, rawCode, code) {
    const generatedLines = rawCode.split('\n');
    const project = generatedProjection(rawCode, code);

    let generatedOffset = 0;
    let attributedBytes = 0;

    for (const [line, mappings] of decoded.entries()) {
        assert(line < generatedLines.length, 'SWC map points past generated lines');
        const length = generatedLines[line].length;
        const points = [];
        for (const [column, originalSource, originalLine, originalColumn] of mappings) {
            assert(column >= 0 && column <= length, 'SWC map points past generated columns');
            const offset = project(generatedOffset + column);
            let module;
            if (originalSource !== undefined) {
                assert(originalSource === 0 && originalColumn >= 0 &&
                    originalColumn <= (source[originalLine]?.length ?? -1),
                    'SWC map points past its original source');
                if (!splitsSurrogatePair(code, offset)) {
                    module = originAt(originalLine, originalColumn);
                }
            }

            const previousPoint = points.at(-1);
            if (previousPoint?.offset === offset) {
                if (previousPoint.module !== module) {
                    previousPoint.module = undefined;
                }
            } else {
                points.push({ offset, module });
            }
        }

        let previousPoint;
        let previousModule;
        for (const point of points) {
            // Use same-line spans whose two mapping points agree. Unmapped
            // points and changes in module origin separate ranges.
            const module = point.module === previousPoint?.module ? point.module : undefined;
            if (module) {
                const bytes = Buffer.byteLength(code.slice(previousPoint.offset, point.offset));
                module.attributedBytes += bytes;
                module.rangeCount += Number(module !== previousModule);
                attributedBytes += bytes;
            }
            previousModule = module;
            previousPoint = point;
        }
        generatedOffset += length + 1;
    }
    return attributedBytes;
}

function byteRangeOrigins(ranges, lines, bytes) {
    const byLine = new Map();
    let offset = 0;
    let line = 0;
    const mapped = [];
    let previousEnd = 0;
    const isUtf8Boundary = index => index === bytes.length || (bytes[index] & 0xc0) !== 0x80;
    for (const { name, start, end } of ranges.slice().sort((left, right) => left.start - right.start)) {
        assert(
            Number.isInteger(start) && Number.isInteger(end) && previousEnd <= start &&
                start < end && end <= bytes.length && isUtf8Boundary(start) && isUtf8Boundary(end),
            'Overlapping or invalid source byte range'
        );
        previousEnd = end;
        const region = { name, attributedBytes: 0, rangeCount: 0 };
        mapped.push(region);
        while (offset < end) {
            const contentEnd = offset + Buffer.byteLength(lines[line]);
            if (contentEnd > start) {
                const from = bytes.subarray(offset, Math.max(offset, start)).toString('utf8').length;
                const to = bytes.subarray(offset, Math.min(contentEnd, end)).toString('utf8').length;
                const columns = byLine.get(line) ?? [];
                columns.push({ from, to, region });
                byLine.set(line, columns);
            }
            if (contentEnd >= end) {
                break;
            }
            offset = contentEnd + 1;
            ++line;
        }
    }
    return {
        mapped,
        originAt: (line, column) => byLine.get(line)?.find(({ from, to }) => from <= column && column < to)?.region
    };
}

export function bundleInventory(modules, version, location) {
    const components = modules.map(({ path, packedSha256 }) => ({
        type: 'file',
        'bom-ref': 'highcharts:module:' + path,
        name: path,
        version,
        supplier: { name: 'Highsoft AS' },
        properties: [{ name: 'highcharts:packed-esm:sha256', value: packedSha256 }],
        evidence: { occurrences: [{ location }] }
    }));

    return {
        components,
        dependencies: components.length ? [
            { ref: 'product', dependsOn: components.map(component => component['bom-ref']) }
        ] : []
    };
}

export async function attributeBundle({
    entry, source, bundle, map, expectedMapSha256, files, version, sourceRoot = './code/', sourceRegions = [],
    sourceByteRanges = []
}) {
    const sourceBytes = Buffer.from(source);
    const bundleBytes = Buffer.from(bundle);
    const sourceText = sourceBytes.toString('utf8');
    assert(sourceBytes.equals(Buffer.from(sourceText)), `Source for ${entry} is not valid UTF-8`);

    const replay = await scriptsMinify(sourceText, ('/' + entry).includes('/esm/'));
    assert(bundleBytes.equals(Buffer.from(replay.code)), `The minified entry differs from SWC replay (${entry})`);
    const mapSha256 = sha256(replay.map);
    assert(map === undefined ? mapSha256 === expectedMapSha256 : Buffer.from(map).equals(Buffer.from(replay.map)),
        `The source map differs from SWC replay (${entry})`);

    const sourceMap = JSON.parse(replay.raw.map);
    const emptyReplay = !bundleBytes.length && !sourceMap.sources.length && !sourceMap.mappings;
    assert(sourceMap.version === 3 && (emptyReplay || (sourceMap.sources.length === 1 &&
        sourceMap.sourcesContent.length === 1 && sourceMap.sourcesContent[0] === sourceText)),
        `SWC map for ${entry} does not describe the verified source`);

    const lines = sourceText.split('\n');
    const { origins, modules } = moduleLines(lines, files, sourceRoot);
    const regions = sourceRegions.map(({ name, start, end }) => {
        assert(Number.isInteger(start) && Number.isInteger(end) && 0 <= start && start < end && end <= lines.length &&
            !origins.slice(start, end).some(Boolean), `Overlapping or invalid verified source region in ${entry}`);
        const region = { name, attributedBytes: 0, rangeCount: 0 };
        origins.fill(region, start, end);
        return region;
    });
    const decoded = decode(sourceMap.mappings);
    const allAttributedBytes = countMappedBytes(decoded, lines, line => origins[line], replay.raw.code, replay.code);
    const attributedBytes = allAttributedBytes - regions.reduce((sum, region) => sum + region.attributedBytes, 0);
    assert(allAttributedBytes <= bundleBytes.length, `SWC attributed more bytes than shipped in ${entry}`);
    const included = [...modules.values()]
        .filter(module => module.attributedBytes)
        .sort((left, right) => (left.path < right.path ? -1 : Number(left.path > right.path)));

    // Byte ranges can be inside a first-party module. Calculate this evidence
    // independently so they do not change the first-party byte summary.
    let mappedSourceByteRanges;
    if (sourceByteRanges.length) {
        const { mapped, originAt } = byteRangeOrigins(sourceByteRanges, lines, sourceBytes);
        countMappedBytes(decoded, lines, originAt, replay.raw.code, replay.code);
        mappedSourceByteRanges = mapped.filter(({ attributedBytes }) => attributedBytes > 0);
    }

    return {
        npm: bundleInventory(included, version, entry),
        zip: bundleInventory(included, version, 'code/' + entry),
        ...(regions.length && { sourceRegions: regions }),
        ...(mappedSourceByteRanges?.length && { sourceByteRanges: mappedSourceByteRanges }),
        summary: {
            entrySha256: sha256(bundleBytes),
            sourceSha256: sha256(sourceBytes),
            mapSha256,
            bundleBytes: bundleBytes.length,
            attributedBytes,
            unattributedBytes: bundleBytes.length - attributedBytes,
            modules: included
        }
    };
}
