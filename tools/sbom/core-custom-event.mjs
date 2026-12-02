/*
 * Copyright (C) Highsoft AS
 */

const ref = 'highcharts:copied-source:custom-event-polyfill';
const sourceRangeSha256 = 'abe0fb044f9d67576c046af589da69414a224b893c0bd468df8851aeb042f281';
const members = [
    ['code/es5/highcharts.js',
        '15c0c11ecda5a9e6c7c354be4d9ee1a77f66ed266c96215229408645a44dc73e', 2104, 2423,
        'af95cec42b2112ffb21e0a5c204a5c60b3ae7daea85e45018c37b89b76d893c2'],
    ['code/es5/highcharts.src.js',
        'f2afadf3c36caca9cbcf54c3856d21c21f293d33ffa573e69eb46d0b54878bdc', 5936, 6497, sourceRangeSha256],
    ['code/es5/polyfills.js',
        'e755e854b623786569fe6d25271c1b3ed97fb104407ab6459ba90ddf6c656d51', 3611, 4172, sourceRangeSha256],
    ['code/es5/es-modules/masters-es5/polyfills.js',
        'e01ec3c19bf9d2c29c52bb45d951d9dfaaec3b04ed70f2e27f13e3cd8afb4957', 2884, 3445, sourceRangeSha256]
];

export function addCustomEventPolyfill(bom, channel, digests) {
    if (channel !== 'zip' || bom.metadata.component.version !== '13.1.1') {
        return;
    }
    const components = new Map(bom.components.map(component => [component['bom-ref'], component]));
    const nodes = new Map(bom.dependencies.map(node => [node.ref, node]));
    const occurrences = [];
    const properties = [
        { name: 'highcharts:copied-source:license-status', value: 'unresolved' },
        {
            name: 'highcharts:copied-source:upstream-whitespace-stripped-sha256',
            value: '2dce07afa26c893a9849bc157a2d9d1a537bafb4b2a63da798bbe032922a4b45'
        }
    ];
    for (const [location, memberSha256, start, end, snippetSha256] of members) {
        const parentRef = 'highcharts:module:' + location.slice('code/'.length);
        const parent = components.get(parentRef);
        if (digests.get(location) !== memberSha256 || parent?.type !== 'file' ||
            !parent.hashes?.some(({ alg, content }) => alg === 'SHA-256' && content === memberSha256) ||
            !parent.evidence?.occurrences?.some(occurrence => occurrence.location === location)) {
            continue;
        }
        const parentNode = nodes.get(parentRef);
        if (parentNode) {
            parentNode.dependsOn.push(ref);
        } else {
            bom.dependencies.push({ ref: parentRef, dependsOn: [ref] });
        }
        occurrences.push({ location });
        properties.push({
            name: 'highcharts:copied-source:byte-range:' + location,
            value: JSON.stringify({ start, end, sha256: snippetSha256 })
        });
    }
    if (!occurrences.length) {
        return;
    }
    bom.components.push({
        type: 'library',
        'bom-ref': ref,
        name: 'MDN CustomEvent polyfill adaptation',
        externalReferences: [
            {
                type: 'website',
                url: 'https://web.archive.org/web/20160514124416id_/https://developer.mozilla.org/en-US/docs/Web/API/CustomEvent/CustomEvent',
                comment: 'The archived MDN example precedes and matches the Stack Overflow answer.'
            },
            {
                type: 'website',
                url: 'https://stackoverflow.com/a/37566606',
                comment: 'The copied Stack Overflow example identifies MDN as its source.'
            },
            {
                type: 'documentation',
                url: 'https://github.com/highcharts/highcharts/issues/21098#issuecomment-2095935287',
                comment: 'The Highcharts compatibility discussion links the specific answer.'
            },
            {
                type: 'vcs',
                url: 'https://github.com/highcharts/highcharts/blob/bb8b2066021cfe92bced043a1a13d7100510987f/docs/getting-started/system-requirements.md#L81-L94',
                comment: 'This example matches the Stack Overflow sample.'
            },
            {
                type: 'vcs',
                url: 'https://github.com/highcharts/highcharts/commit/33acc29252cc687091dbc1dd34c6f14b8b7422b2',
                comment: 'The same change removes the example and moves the implementation into the ES5 polyfill source.'
            }
        ],
        evidence: { occurrences },
        properties
    });
    bom.dependencies.push({ ref, dependsOn: [] });
}
