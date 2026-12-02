/*
 * Copyright (C) Highsoft AS
 */

import { addCustomEventPolyfill } from './core-custom-event.mjs';
import { coreFileProvenance } from './core-provenance.mjs';
import { coreRuntimeRequirements } from './core-runtime-requirements.mjs';
import { addCoreRuntimeUrls } from './core-runtime-urls.mjs';
import { recordLegacyIconDifference } from './core-webpack-provenance.mjs';

function chartFileCategory(path) {
    const codePath = path.replace(/^code\//u, '');
    if (/\.(?:js|cjs|mjs)$/u.test(path)) {
        if (codePath.startsWith('es-modules/')) {
            return 'standalone-esm';
        }
        if (codePath.startsWith('es5/')) {
            return 'legacy-es5';
        }
        if (codePath.startsWith('esm/')) {
            return 'esm-bundles';
        }
        if (codePath.startsWith('lib/')) {
            return 'vendor-javascript';
        }
        return codePath.endsWith('.src.js') ? 'source-bundles' : 'entry-javascript';
    }
    if (path.endsWith('.d.ts')) {
        return 'typescript-declarations';
    }
    if (path.endsWith('.map')) {
        return 'source-maps';
    }
    if (path.endsWith('.css')) {
        return 'stylesheets';
    }
    if (path.endsWith('.html')) {
        return path.startsWith('examples/') ? 'example-html' : 'other-html';
    }
    if (/\.(?:svg|png|jpe?g|gif|webp)$/u.test(path)) {
        return 'images';
    }
    if (/\.(?:woff2?|ttf|otf)$/u.test(path)) {
        return 'fonts';
    }
    if (path.endsWith('.json')) {
        return 'json';
    }
    return 'other-files';
}

function chartFileSummary(files, components) {
    const occurrences = new Set(components.flatMap(component =>
        (component.evidence?.occurrences ?? []).map(({ location }) => location)
    ));
    const categories = new Map();
    let filesWithComponentOccurrences = 0;
    for (const [path] of files) {
        const category = chartFileCategory(path);
        const counts = categories.get(category) ?? { category, indexedFiles: 0, filesWithComponentOccurrences: 0 };
        const hasOccurrence = Number(occurrences.has(path));
        ++counts.indexedFiles;
        counts.filesWithComponentOccurrences += hasOccurrence;
        filesWithComponentOccurrences += hasOccurrence;
        categories.set(category, counts);
    }
    return { indexedFiles: files.length, filesWithComponentOccurrences, categories: [...categories.values()] };
}

function addCoreReleaseMetadata(component, source, files) {
    const digests = new Map(files);
    const references = component.externalReferences ??= [];
    references.push({ type: 'distribution', url: source.url, hashes: component.hashes });
    if (source.channel === 'npm') {
        component.purl = 'pkg:npm/highcharts@' + component.version;
        component.properties = source.externalPeers.map(peer => ({
            name: 'highcharts:declared-peer:' + peer.name,
            value: JSON.stringify({ range: peer.range, optional: peer.optional, purpose: peer.purpose })
        }));
        if (digests.get('LICENSE.txt') === '46db1c6758029ffeb4e66bde22655fa23910ab6f10c366b501bf6cee96b32406') {
            references.push(
                { type: 'license', url: 'https://www.highcharts.com/license', comment: 'Commercial terms in LICENSE.txt.' },
                { type: 'license', url: 'https://www.highcharts.com/license-eula', comment: 'Non-commercial terms in LICENSE.txt.' }
            );
        }
    } else if (digests.get('code/highcharts.js') === 'd8eff087665964775f068b2ebc7d54f23458e7a4dc18c519697365b1800f5732') {
        references.push({ type: 'license', url: 'https://www.highcharts.com/license', comment: 'License URL in the shipped Highcharts banner.' });
    }
}

export function coreReleaseEvidence(bom, files, source, replayedEntries) {
    const { components } = bom;
    const extra = {};
    extra.fileSummary = chartFileSummary(files, components);
    const { summary, externalReferences, verifiedMembers } = coreFileProvenance(source.channel, files);
    const memberDigests = new Map(files);
    for (const { entry, entrySha256, sourceSha256, mapSha256 } of replayedEntries) {
        const member = 'code/' + entry;
        for (const [path, hash] of [
            [member, entrySha256], [member.replace(/\.js$/u, '.src.js'), sourceSha256], [member + '.map', mapSha256]
        ]) {
            if (hash && memberDigests.get(path) === hash) {
                verifiedMembers.add(path);
            }
        }
    }
    if (source.channel === 'zip') {
        addCustomEventPolyfill(bom, source.channel, memberDigests);
        recordLegacyIconDifference(components);
        for (const component of components) {
            if (component.purl === 'pkg:npm/jspdf@4.2.1' || component.purl === 'pkg:npm/svg2pdf.js@2.7.0') {
                for (const { location } of component.evidence.occurrences) {
                    verifiedMembers.add(location);
                }
            }
        }
    }
    const filesWithoutEvidence = files.map(([path]) => path).filter(path => !verifiedMembers.has(path));
    extra.fileProvenance = {
        ...summary,
        status: filesWithoutEvidence.length ? 'partial' : 'complete',
        filesWithEvidence: files.length - filesWithoutEvidence.length,
        filesWithoutEvidence
    };
    if (externalReferences.length) {
        bom.metadata.component.externalReferences = externalReferences;
    }
    for (const component of components) {
        const digest = component.properties?.find(property => property.name === 'highcharts:packed-esm:sha256')?.value;
        if (digest === '3040e55f1bb8b41bd8c0de9fe59cff4b1d18a75ad332127302c1c44c0c595644' ||
            digest === '2fce1ff90ce935e30795e36563e32a8d19b1ae4de34ff9e5ce16c839a01bed86') {
            (component.externalReferences ??= []).push({
                type: 'documentation',
                url: 'https://www.benfrederickson.com/better-venn-diagrams/',
                comment: 'The shipped Venn module credits Ben Frederickson for its layout algorithm.'
            });
        }
    }
    const root = bom.metadata.component;
    addCoreReleaseMetadata(root, source, files);
    const runtimeUrls = addCoreRuntimeUrls(components, files, source.channel, root.version);
    if (runtimeUrls.length) {
        extra.runtimeUrlEvidence = runtimeUrls;
    }
    const runtimeRequirements = coreRuntimeRequirements(source.channel, files, root.version);
    if (runtimeRequirements.length) {
        extra.runtimeRequirements = runtimeRequirements;
        (root.properties ??= []).push(...runtimeRequirements.map(requirement => ({
            name: 'highcharts:conditional-runtime-requirement',
            value: JSON.stringify(requirement)
        })));
    }
    return extra;
}
