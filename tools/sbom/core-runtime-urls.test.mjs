/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addCoreRuntimeEvidence } from './core-runtime-evidence.mjs';

const darkPath = 'es-modules/Extensions/Themes/DarkUnica.js';
const darkHash = '0dc605459319ae38bf98fb60da04f0ffe01b49aab32fdbc06bd283e5eb2a2d1b';
const zipDarkPath = 'es5/themes/dark-unica.js';
const zipDarkHash = 'c5bbe778e92244bb311d10e8e4e50a5a71238c5c5b6250aca2098f50ec971289';
const exportingPath = 'es-modules/Extensions/Exporting/Exporting.js';
const exportingHash = '6e9abfbabb494d252a3dfa208fca91fe2ea3d683de9aad8f7006ab98469c9cbd';
const exportingDefaults = 'es-modules/Extensions/Exporting/ExportingDefaults.js';
const exportingDefaultsHash = 'f8ed68de00708abd9a437ec644939508f7283310268e1c88fb5888488211e19e';

function component(path, content, channel = 'npm') {
    return {
        type: 'file',
        'bom-ref': 'highcharts:module:' + path,
        hashes: [{ alg: 'SHA-256', content }],
        evidence: { occurrences: [{ location: channel === 'zip' ? 'code/' + path : path }] }
    };
}

function addCoreRuntimeUrls(components, files, channel, version) {
    return addCoreRuntimeEvidence(components, files, channel, version).runtimeUrlEvidence;
}

test('proves only archive-local JS callers with the pinned runtime URL bytes', () => {
    const npm = [component(darkPath, darkHash), component(zipDarkPath, zipDarkHash)];
    const files = [[darkPath, darkHash], [zipDarkPath, zipDarkHash]];
    assert.deepEqual(addCoreRuntimeUrls(npm, files, 'npm', '13.1.2'), []);
    assert.deepEqual(addCoreRuntimeUrls(npm, files, 'cdn', '13.1.1'), []);
    assert.deepEqual(addCoreRuntimeUrls(npm, files, 'zip', '13.1.1'), []);
    assert.deepEqual(addCoreRuntimeUrls(npm, [[darkPath, 'a'.repeat(64)]], 'npm', '13.1.1'), []);
    const [entry] = addCoreRuntimeUrls(npm, files, 'npm', '13.1.1');
    assert.equal(entry.location, darkPath);
    assert.equal(entry.sha256, darkHash);
    assert.equal(entry.references.length, 1);
    const [reference] = entry.references;
    assert.equal(reference.url, 'https://fonts.googleapis.com/css?family=Unica+One');
    assert.equal(reference.scope, 'optional-runtime');
    assert.equal(reference.status, 'external');
    assert.equal(npm[0].externalReferences[0].url, reference.url);
    assert(!npm[1].externalReferences);
    const zip = component(zipDarkPath, zipDarkHash, 'zip');
    const [legacy] = addCoreRuntimeUrls([zip], [['code/' + zipDarkPath, zipDarkHash]], 'zip', '13.1.1');
    assert.equal(legacy.location, 'code/' + zipDarkPath);
    assert.equal(zip.externalReferences[0].url, reference.url);
    assert.deepEqual(addCoreRuntimeUrls([component(darkPath, 'a'.repeat(64))], files, 'npm', '13.1.1'), []);
});

test('checks the shared exporting caller and its defaults independently in both archives', () => {
    const stale = '0'.repeat(64);
    for (const [channel, directory, callerHash, defaultsHash] of [
        ['npm', '', exportingHash, exportingDefaultsHash],
        ['zip', 'es5/', '2ba1d93a3f7945ba65f8d9b22b27b359ec812f3b1312769deb8c5ee5fee4c742',
            '978be4094ccc76f5f895d1e0ea4f9f77fe65fc6c526064e5c2455236b09bd830']
    ]) {
        const path = directory + exportingPath;
        const prefix = channel === 'zip' ? 'code/' : '';
        const callerLocation = prefix + path;
        const defaultsLocation = prefix + directory + exportingDefaults;
        const files = [[callerLocation, callerHash], [defaultsLocation, defaultsHash]];

        const caller = component(path, callerHash, channel);
        const missingDefaults = addCoreRuntimeEvidence([caller], [files[0]], channel, '13.1.1');
        const changedDefaults = addCoreRuntimeEvidence([caller], [files[0], [defaultsLocation, stale]], channel, '13.1.1');
        const changedCaller = addCoreRuntimeEvidence([caller], [[callerLocation, stale], files[1]], channel, '13.1.1');
        assert.deepEqual(missingDefaults.runtimeUrlEvidence, []);
        assert.deepEqual(changedDefaults.runtimeUrlEvidence, []);
        assert.deepEqual(changedCaller.runtimeUrlEvidence, []);
        assert.deepEqual(changedCaller.runtimeRequirements, []);
        assert(!caller.externalReferences);
        assert(!caller.properties);

        const { runtimeRequirements, runtimeUrlEvidence: [entry] } =
            addCoreRuntimeEvidence([caller], files, channel, '13.1.1');
        assert.equal(runtimeRequirements.length, 1);
        assert.deepEqual(runtimeRequirements[0].targets, ['canvg.js']);
        assert.deepEqual(runtimeRequirements[0].callers, [{ location: callerLocation, sha256: callerHash }]);
        assert.deepEqual(missingDefaults.runtimeRequirements, runtimeRequirements);
        assert.deepEqual(changedDefaults.runtimeRequirements, runtimeRequirements);
        const [reference] = entry.references;
        assert.equal(reference.urlTemplate, 'https://export-svg.highcharts.com?v=${H.version}');
        assert.equal(caller.externalReferences[0].url, 'https://export-svg.highcharts.com');
        assert.deepEqual(reference.configuration, [{ location: defaultsLocation, sha256: defaultsHash }]);
        assert.deepEqual(JSON.parse(caller.properties[0].value), reference);
    }
});

test('records spreadsheet and tile templates separately from concrete URL identities', () => {
    const google = 'es-modules/Data/Connectors/GoogleSheetsConnector.js';
    const googleHash = '2f1d9f6cf631cbe4a44896499527902fc67b7fcc0b02a66ac72c5249198f82ba';
    const tile = 'es-modules/Series/TiledWebMap/TiledWebMapSeries.js';
    const tileHash = '8ff5c4dd51272be07ab3b6f19983fc9d9391799196a7764d481218302a44027e';
    const registry = 'es-modules/Maps/TilesProviders/TilesProviderRegistry.js';
    const registryHash = '692c0d16889cf769f758a9857081a4683e7db1955575ad9afb7991f24747416a';
    const lima = 'es-modules/Maps/TilesProviders/LimaLabs.js';
    const limaHash = '21aba337d27887a1f4b13e5f7675fe83c5037e102f44795f323cd0c9503da537';
    const street = 'es-modules/Maps/TilesProviders/OpenStreetMap.js';
    const streetHash = '9e521d0ca3244e551fb035b2bcdd2a37075c8f91f1851e230bb94e2980b57649';
    const components = [component(google, googleHash), component(tile, tileHash)];
    const files = [[google, googleHash], [tile, tileHash], [registry, registryHash],
        [lima, limaHash], [street, 'f'.repeat(64)]];
    const report = addCoreRuntimeUrls(components, files, 'npm', '13.1.1');
    assert.equal(report.length, 2);
    const [sheet, map] = report;
    assert.equal(sheet.references[0].credentialParameter, 'key');
    assert.match(sheet.references[0].urlTemplate, /\{spreadsheetKey\}.*key=\{apiKey\}/u);
    assert.equal(components[0].externalReferences[0].url, 'https://sheets.googleapis.com/v4/spreadsheets');
    assert.equal(map.references.length, 1);
    const [reference] = map.references;
    assert.equal(reference.urlTemplate, 'https://cdn.lima-labs.com/{zoom}/{x}/{y}.png?api={apikey}');
    assert.equal(reference.credentialParameter, 'api');
    assert.deepEqual(reference.configuration, [{ location: registry, sha256: registryHash },
        { location: lima, sha256: limaHash }]);
    assert(!components[1].externalReferences);
    const [, withStreet] = addCoreRuntimeUrls([component(google, googleHash), component(tile, tileHash)],
        [...files.slice(0, -1), [street, streetHash]], 'npm', '13.1.1');
    assert.equal(withStreet.references.length, 4);
    assert(withStreet.references.some(({ urlTemplate }) =>
        urlTemplate === 'https://tile.openstreetmap.org/{zoom}/{x}/{y}.png'));
    assert.deepEqual(addCoreRuntimeUrls([component(tile, tileHash)],
        [[tile, tileHash], [registry, '0'.repeat(64)], [lima, limaHash]], 'npm', '13.1.1'), []);
});
