/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { coreRuntimeRequirements } from './core-runtime-requirements.mjs';

test('conditional providers are bound to the specific archive caller bytes', () => {
    const caller = 'es-modules/Maps/GeoJSONComposition.js';
    const hash = '8bdb1205981ecd95bdec001d9efa521ed01998a84e98d537bbf3b7c455be4c97';
    const files = [[caller, hash], ['es5/' + caller, '0'.repeat(64)]];
    const [requirement] = coreRuntimeRequirements('npm', files);
    assert.deepEqual(requirement.callers, [{ location: caller, sha256: hash }]);
    assert.deepEqual(requirement.targets, ['proj4']);
    assert.deepEqual(coreRuntimeRequirements('zip', files), []);
});
