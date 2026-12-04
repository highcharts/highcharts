/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { addCoreFonts } from './core-fonts.mjs';

test('attributes only the matching released font and preserves the existing component graph', () => {
    const folder = 'graphics/cyber-monday/fonts/';
    const location = folder + 'OpenSans-Regular.woff';
    const hash = 'df94fda8a45ff8cb538cf05b4422d16894f9a3513bb1f88a3dd5897410465ea7';
    const details = { components: [], dependencies: [{ ref: 'product', dependsOn: ['existing'] }], notes: [] };
    addCoreFonts(details, [
        [location, hash],
        [folder + 'ibm-plex-sans-v19-latin-regular.woff2', '0'.repeat(64)],
        ['elsewhere/OpenSans-Regular.woff', hash]
    ]);
    assert.equal(details.components.length, 1);
    const [font] = details.components;
    assert.equal(font.version, '1.10');
    assert.equal(font.licenses[0].license.id, 'Apache-2.0');
    assert.match(font.externalReferences[1].url, /npm-font-open-sans-1\.1\.0\.tgz$/u);
    assert.deepEqual(font.evidence.occurrences, [{ location }]);
    assert.equal(font.hashes[0].content, hash);
    assert.equal(font.externalReferences[0].hashes[0].content,
        '2e1587380141daff4e10a8e3db8f7ae5887102ab7576bff43049590f637ac20b');
    assert.deepEqual(details.dependencies[0].dependsOn, ['existing', font['bom-ref']]);
    assert.equal(details.notes.length, 1);
    assert.match(details.notes[0], /regular\.woff2.*changed/u);
});
