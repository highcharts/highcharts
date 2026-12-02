/*
 * Copyright (C) Highsoft AS
 */

// Core 13.1.1 ZIP bytes reproduce the release font binaries decoded and
// re-encoded as UTF-8. Versions and attribution come from the originals'
// OpenType name tables. Keep both digests to distinguish the damaged copies.
const revision = '81b13135ebaf3a2bedc9383b7f4aa84bde77eda6';
const directory = 'graphics/cyber-monday/fonts/';
const fonts = [
    {
        file: 'OpenSans-Regular.woff',
        source: '2e1587380141daff4e10a8e3db8f7ae5887102ab7576bff43049590f637ac20b',
        shipped: 'df94fda8a45ff8cb538cf05b4422d16894f9a3513bb1f88a3dd5897410465ea7'
    },
    {
        file: 'ibm-plex-sans-v19-latin-100.woff2',
        source: '8793941c4377d557065b7e98db2093a7b305fe5c9cf097a7e426e12f12e73f72',
        shipped: '18bc574eda5d64527a08bb6747e21876279a83283f46de8635682a13636a9527'
    },
    {
        file: 'ibm-plex-sans-v19-latin-200.woff2',
        source: 'ea7f53d0f3c0177b20a3604c7263e406013ea8def4fa82f7a09361a8ac6845c2',
        shipped: '94ae45e958a6b2e1b76a3baaad981c78fc591c1042cb29fda138ed57d1088d49'
    },
    {
        file: 'ibm-plex-sans-v19-latin-300.woff2',
        source: 'bd8cf80ac0e7f7fa126a0cbe0f16d568325a156ca744e8f1e6aef14a9f23e2b2',
        shipped: '4e20023ab294bbc27e08f2cf9f83741211cb811b9fe5bbe0a1bdaaa3e5e901aa'
    },
    {
        file: 'ibm-plex-sans-v19-latin-500.woff2',
        source: '5ef914e59b0047a261844d96acabb60c34d3acab6b85ea24198726ce4781fd37',
        shipped: '97ca435add7213ff8c04a6cb71d350170c79eeb9abab9246d3c8141624f46579'
    },
    {
        file: 'ibm-plex-sans-v19-latin-600.woff2',
        source: '31535a91ce3f6b8ed3ddedadab1e49957e2220263a640df1a3f14f6fdfe15eb6',
        shipped: '839f41b9c35a5c7f4312bc278cc928d1a3f75740668fb1cf2ed7b066f6f88419'
    },
    {
        file: 'ibm-plex-sans-v19-latin-700.woff2',
        source: 'fff71a83690454ee6ea9014780a6797408918cb90cde1f0f3be65ea28a03c678',
        shipped: 'bed017d0399def7360a9d92733be2da880114fc478deb31d1338b64fbd53b141'
    },
    {
        file: 'ibm-plex-sans-v19-latin-regular.woff2',
        source: 'db71f8a28ad8501544fb4e7668e3c6d0b731760b6f20de3525ebaeba597f1922',
        shipped: '5a32af0ea47948cb85215917f7a80f157a34ea96f7e3e7c9e5ced551aa51206e'
    }
];

export function addCoreFonts(details, files) {
    const digests = new Map(files);
    const references = [];
    for (const { file, source, shipped } of fonts) {
        const location = directory + file;
        if (!digests.has(location)) {
            continue;
        }
        if (digests.get(location) !== shipped) {
            details.notes.push('Font attribution unavailable for ' + location + ': shipped SHA-256 changed.');
            continue;
        }
        const openSans = file === 'OpenSans-Regular.woff';
        const ref = 'highcharts:font:' + file;
        references.push(ref);
        details.components.push({
            type: 'file',
            'bom-ref': ref,
            name: file,
            version: openSans ? '1.10' : '3.2',
            copyright: openSans ? 'Digitized data copyright © 2010-2011, Google Corporation.' :
                'Copyright 2018 IBM Corp. All rights reserved.',
            description: 'Example font distributed after a lossy UTF-8 conversion of the release source.',
            hashes: [{ alg: 'SHA-256', content: shipped }],
            externalReferences: [{
                type: 'vcs',
                url: 'https://github.com/highcharts/highcharts/blob/' + revision + '/samples/' + location,
                hashes: [{ alg: 'SHA-256', content: source }]
            }],
            evidence: { occurrences: [{ location }] },
            ...(!openSans && { licenses: [{ license: { name: 'SIL Open Font License', url: 'https://openfontlicense.org/' } }] })
        });
    }
    if (references.length) {
        const root = details.dependencies.find(({ ref }) => ref === 'product');
        if (root) {
            root.dependsOn.push(...references);
        } else {
            details.dependencies.push({ ref: 'product', dependsOn: references });
        }
    }
}
