/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { addCoreRuntimeEvidence } from './core-runtime-evidence.mjs';

const autoload = createRequire(import.meta.url)('./core-autoload-pins.json');

function coreRuntimeRequirements(channel, files, version) {
    return addCoreRuntimeEvidence([], files, channel, version).runtimeRequirements;
}

test('conditional providers are bound to the specific archive caller bytes', () => {
    const caller = 'es-modules/Maps/GeoJSONComposition.js';
    const hash = '8bdb1205981ecd95bdec001d9efa521ed01998a84e98d537bbf3b7c455be4c97';
    const files = [[caller, hash], ['es5/' + caller, '0'.repeat(64)]];
    const [requirement] = coreRuntimeRequirements('npm', files);
    assert.deepEqual(requirement.callers, [{ location: caller, sha256: hash }]);
    assert.deepEqual(requirement.targets, ['proj4']);
    assert.deepEqual(coreRuntimeRequirements('zip', files), []);
});

function packedAutoloadFiles(prefix = '') {
    return [
        ...[autoload.mapping, autoload.loader].map(({ path, sha256 }) => [prefix + path, sha256]),
        ...Object.entries(autoload.callers).map(([path, digest]) => [prefix + path, digest]),
        ...Object.entries(autoload.files).filter(([, [, zip]]) => !prefix || zip)
            .map(([path, [digest]]) => [prefix + path, digest])
    ];
}

test('binds all finite autoload candidates to their archive and loader route', () => {
    for (const [channel, prefix, expected] of [
        ['npm', '', [107, 107, 107, 107]], ['zip', 'code/', [107, 107, 62, 62]]
    ]) {
        const [requirement] = coreRuntimeRequirements(channel, packedAutoloadFiles(prefix), '13.1.1');
        const evidence = requirement.autoload;
        assert.equal(evidence.status, 'conditional');
        assert.equal(evidence.optionMappings, 168);
        assert.deepEqual(evidence.factoryTargets, {
            stockChart: 'modules/stock',
            ganttChart: 'modules/gantt',
            mapChart: 'modules/map'
        });
        for (const [index, { mode, extension, caller, candidates }] of evidence.routes.entries()) {
            const directory = mode === 'relative-esm-import' ? 'esm/' : '';
            assert.equal(caller.location, prefix + directory + 'highcharts-autoload' + extension);
            assert.equal(candidates.length, 107);
            assert.equal(candidates.filter(({ status }) => status === 'eligible').length, expected[index]);
            assert.equal(candidates.filter(({ status }) => status === 'missing').length, 107 - expected[index]);
            assert(candidates.every(candidate => candidate.location.startsWith(prefix + directory) &&
                candidate.location.endsWith(extension) && (candidate.status === 'missing' || /^[0-9a-f]{64}$/u.test(candidate.sha256))));
        }
        assert.equal(evidence.stylesheets.relativeEsm, 'skipped');
        assert.deepEqual(evidence.stylesheets.candidates.map(({ location }) => location), [
            prefix + 'css/highcharts.css', prefix + 'css/stocktools/gui.css', prefix + 'css/annotations/popup.css'
        ]);
        assert(evidence.stylesheets.candidates.every(({ status }) => status === 'eligible'));
    }
});

test('withholds stale mapping and loader evidence and isolates a stale target', () => {
    const files = new Map(packedAutoloadFiles());
    const candidatePath = 'esm/modules/accessibility.js';
    const caller = 'esm/highcharts-autoload.js';
    const stale = '0'.repeat(64);
    function eligible() {
        return coreRuntimeRequirements('npm', [...files], '13.1.1')[0]?.autoload;
    }
    files.set(candidatePath, stale);
    const candidates = eligible().routes[0].candidates;
    assert.deepEqual(candidates.find(({ location }) => location === candidatePath), {
        location: candidatePath,
        status: 'unverified',
        observedSha256: stale,
        expectedSha256: autoload.files[candidatePath][0]
    });
    assert.equal(candidates.filter(({ status }) => status === 'eligible').length, 106);

    files.set(caller, stale);
    const { routes } = eligible();
    assert.equal(routes[0].caller.status, 'unverified');
    assert(!routes[0].candidates);
    assert.equal(routes[1].candidates.length, 107);

    files.set(autoload.mapping.path, stale);
    assert.equal(eligible().status, 'unavailable');
    assert.equal(eligible().mapping.status, 'unverified');
    assert(!eligible().routes);

    files.set(autoload.loader.path, stale);
    assert.deepEqual(coreRuntimeRequirements('npm', [...files], '13.1.1'), []);
    assert(!coreRuntimeRequirements('npm', packedAutoloadFiles(), '13.1.2')[0].autoload);
});
