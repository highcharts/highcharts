/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCustomEventPolyfill } from './core-custom-event.mjs';

const members = [
    ['code/es5/highcharts.js', '15c0c11ecda5a9e6c7c354be4d9ee1a77f66ed266c96215229408645a44dc73e'],
    ['code/es5/highcharts.src.js', 'f2afadf3c36caca9cbcf54c3856d21c21f293d33ffa573e69eb46d0b54878bdc'],
    ['code/es5/polyfills.js', 'e755e854b623786569fe6d25271c1b3ed97fb104407ab6459ba90ddf6c656d51'],
    ['code/es5/es-modules/masters-es5/polyfills.js', 'e01ec3c19bf9d2c29c52bb45d951d9dfaaec3b04ed70f2e27f13e3cd8afb4957']
];
const childRef = 'highcharts:copied-source:custom-event-polyfill';

function chartFixture(version = '13.1.1') {
    const components = members.map(([location, sha256]) => ({
        type: 'file',
        'bom-ref': 'highcharts:module:' + location.slice(5),
        hashes: [{ alg: 'SHA-256', content: sha256 }],
        evidence: { occurrences: [{ location }] }
    }));
    return {
        metadata: { component: { version } },
        components,
        dependencies: components.map(component => ({ ref: component['bom-ref'], dependsOn: [] }))
    };
}

test('pins the four Core ZIP polyfill slices to their exact file components', () => {
    const chart = chartFixture();
    const digests = new Map(members);
    addCustomEventPolyfill(chart, 'zip', digests);
    const component = chart.components.at(-1);
    assert.equal(component['bom-ref'], childRef);
    assert.equal(component.name, 'MDN CustomEvent polyfill adaptation');
    assert(!Object.hasOwn(component, 'purl'));
    assert(!Object.hasOwn(component, 'licenses'));
    assert.deepEqual(component.evidence.occurrences.map(({ location }) => location), members.map(([path]) => path));
    assert.equal(component.externalReferences[0].url,
        'https://web.archive.org/web/20160514124416id_/https://developer.mozilla.org/en-US/docs/Web/API/CustomEvent/CustomEvent');
    const properties = new Map(component.properties.map(({ name, value }) => [name, value]));
    assert.equal(properties.get('highcharts:copied-source:upstream-whitespace-stripped-sha256'),
        '2dce07afa26c893a9849bc157a2d9d1a537bafb4b2a63da798bbe032922a4b45');
    const ranges = members.map(([path]) => JSON.parse(properties.get('highcharts:copied-source:byte-range:' + path)));
    assert.deepEqual(ranges.map(({ start, end }) => [start, end]), [[2104, 2423], [5936, 6497], [3611, 4172], [2884, 3445]]);
    assert.equal(ranges[0].sha256, 'af95cec42b2112ffb21e0a5c204a5c60b3ae7daea85e45018c37b89b76d893c2');
    assert(ranges.slice(1).every(({ sha256 }) =>
        sha256 === 'abe0fb044f9d67576c046af589da69414a224b893c0bd468df8851aeb042f281'));
    assert.deepEqual(chart.dependencies.map(node => node.dependsOn), [[childRef], [childRef], [childRef], [childRef], []]);
});

test('omits only the changed or unsupported CustomEvent occurrences', () => {
    const chart = chartFixture();
    const digests = new Map(members);
    digests.set(members[0][0], '0'.repeat(64));
    chart.components[1].hashes[0].content = '0'.repeat(64);
    chart.components[2].evidence.occurrences[0].location = 'code/modules/polyfills.js';
    addCustomEventPolyfill(chart, 'zip', digests);
    assert.deepEqual(chart.components.at(-1).evidence.occurrences, [{ location: members[3][0] }]);
    assert.deepEqual(chart.dependencies.map(node => node.dependsOn), [[], [], [], [childRef], []]);
});

test('withholds the CustomEvent snippet for other versions and the npm channel', () => {
    for (const [version, channel] of [['13.1.1', 'npm'], ['13.1.0', 'zip']]) {
        const chart = chartFixture(version);
        addCustomEventPolyfill(chart, channel, new Map(members));
        assert.deepEqual(chart, chartFixture(version));
    }
    const chart = chartFixture();
    addCustomEventPolyfill(chart, 'zip', new Map());
    assert.deepEqual(chart, chartFixture());
});
