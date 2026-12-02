/*
 * Copyright (C) Highsoft AS
 */

import { createHash } from 'node:crypto';

const release = {
    repository: 'https://github.com/highcharts/highcharts',
    revision: '81b13135ebaf3a2bedc9383b7f4aa84bde77eda6'
};
const graphicsPaths = [
    { indexedPrefix: 'gfx/', sourcePrefix: 'gfx/' },
    { indexedPrefix: 'graphics/', sourcePrefix: 'samples/graphics/' }
];
const graphics = /^(?:gfx|graphics)\//u;
const utf8 = 'Decode source bytes as UTF-8 with replacement for invalid sequences, then encode as UTF-8.';
const cohorts = {
    npm: [{
        id: 'distribution-files',
        repository: 'https://github.com/highcharts/highcharts-dist',
        revision: '7f33c41a0cf981182701abc77f1f6829b5f22838',
        paths: [{ indexedPrefix: '', sourcePrefix: '' }],
        transform: 'Identity',
        files: 2994,
        sha256: '8e71a5356130bb818e7f2e853ededf82fbb05767615273c88fb4d21d8e918dbc',
        matches: () => true
    }],
    zip: [{
        ...release,
        id: 'svg-graphics',
        paths: graphicsPaths,
        transform: 'Identity',
        files: 173,
        sha256: '53a8b17220c2efd1ebcf7ae2430e840069badc526d7a90d0d1dda4ff15c5a0ae',
        matches: path => graphics.test(path) && path.endsWith('.svg')
    }, {
        ...release,
        id: 'stylesheets',
        paths: [{ indexedPrefix: 'code/css/', sourcePrefix: 'css/' }],
        transform: 'Identity',
        files: 25,
        sha256: '425d78d0677d20dececa13f496cfa9c58966c462660d45aaeda0df5628afba0e',
        matches: path => path.startsWith('code/css/') && path.endsWith('.css')
    }, {
        ...release,
        id: 'raster-graphics',
        paths: graphicsPaths,
        transform: utf8,
        files: 151,
        sha256: '2b0916225097f07cb7fbc209820b97babebac738f0896b40c7af8516213d29ac',
        matches: path => graphics.test(path) && /\.(?:png|jpe?g|gif)$/u.test(path)
    }, {
        ...release,
        id: 'fonts',
        paths: graphicsPaths,
        transform: utf8,
        files: 8,
        sha256: '3f36844f6862b7099ce3f35bafe0f7fb6a29cb08d2295393872eeb8b7ab17565',
        matches: path => graphics.test(path) && /\.woff2?$/u.test(path)
    }, {
        ...release,
        id: 'generated-examples',
        paths: [
            { indexedPrefix: 'examples/', sourcePrefix: 'samples/highcharts/demo/' },
            { indexedPrefix: 'index.html', sourcePrefix: 'tools/gulptasks/dist-examples.js' }
        ],
        transform: 'Generate the example pages and catalogue with the release dist-examples task and Babel 7.29.7.',
        files: 171,
        sha256: 'c84b58bea2b07098e50457ee9caa490918a78b9b9de4816136ad371a5689908e',
        matches: path => path === 'index.html' || (path.startsWith('examples/') && path.endsWith('/index.html'))
    }, {
        ...release,
        id: 'locale-data-and-security-policy',
        paths: [
            { indexedPrefix: 'code/i18n/', sourcePrefix: 'i18n/highcharts/' },
            { indexedPrefix: 'SECURITY.md', sourcePrefix: 'SECURITY.md' }
        ],
        transform: 'Identity',
        files: 5,
        sha256: 'a1274ea37b6d6a1503c4eba2ce9c4d24cdf0d90e0f1e7fb1676c11488dddda4d',
        matches: path => path === 'SECURITY.md' || (path.startsWith('code/i18n/') && path.endsWith('.json'))
    }]
};

const localeBundle = /^(?:(?:es5|esm)\/)?i18n\/(?:fr-FR|nb-NO|zh-CN)(?:\.src)?\.js(?:\.map)?$/u;
const esmShim = /^(?:highstock|highmaps|highcharts-gantt)(?:\.src)?\.js(?:\.map)?$/u;

const compiledPins = {
    npm: {
        modern: { files: 1058, sha256: 'b1d864cf7d55da9ba2045f31a484477a7b332e02b8e9d2d4683fae3ba66817b5' },
        locales: { files: 12, sha256: '1df4507d94019ebecdaed1af06a240c26d5bb26e742e49a2faff3e183039d7ae' },
        shims: { files: 6, sha256: '94e261a356a72feac9bdbf75dbbe7d625b921608c64f3b99b5e6ec626881c128' }
    },
    zip: {
        modern: { files: 1009, sha256: '924ba0c50d4f81903ccdd4e492500104dce57368bc3bfae3d17d85d4696af127' },
        legacy: { files: 1058, sha256: '648d1d1f85595ab7a24a5e9f992e8474aac37eb114c4dba8ae4e69d9d79828fe' },
        locales: { files: 27, sha256: 'c5586eac8600ed725fd63978f6c540d22da3ae8401c4d8343446d3f30703898c' },
        shims: { files: 9, sha256: '4cfc8ebe6dcb9ed8f3290bd60f9460882ff3df84c2750bbc3604e1eefbd831db' }
    }
};

const modernBundle = /^(?:esm\/)?(?:(?:i18n|indicators|modules|themes)\/)?[^/]+\.js$/u;
const modernSourceExceptions = /^(?:esm\/)?modules\/(?:annotations(?:-advanced)?|drilldown)\.js$/u;
const legacySources = /^(?:i18n\/(?:fr-FR|nb-NO|zh-CN)|modules\/arrow-symbols|themes\/(?:avocado|dark-unica|grid-light|high-contrast|sand-signika|sunset))\.js$/u;
const legacySourceBundle = /^(?:(?:i18n|indicators|modules|themes)\/)?[^/]+\.src\.js$/u;
const legacyIconSources = /^modules\/(?:annotations(?:-advanced)?|stock-tools)\.src\.js$/u;
const legacyMinifiedModules = new Set([
    'boost-canvas', 'boost', 'broken-axis', 'current-date-indicator',
    'data-sorting', 'datagrouping', 'debugger', 'drag-panes', 'drilldown',
    'exporting', 'full-screen', 'marker-clusters', 'mouse-wheel-zoom',
    'no-data-to-display', 'non-cartesian-zoom', 'parallel-coordinates',
    'pathfinder', 'pattern-fill', 'price-indicator', 'series-label',
    'series-on-point', 'sonification', 'static-scale'
]);
const webpack = 'TypeScript 5.9.3 and Webpack 5.110.2 with the release configuration and product metadata.';
const minification = 'Minified with the release SWC 1.16.1 options.';
const es5Ancestry = 'Compared the release ES5 rebuild against the shipped source ASTs, allowing formatting, ' +
    'pinned TypeScript __extends initializers, and string construction lowering. ' +
    'The comparison establishes structural ancestry and allows runtime differences.';

function legacyMinified(path) {
    return legacySources.test(path) || path === 'themes/adaptive.js' ||
        (path.startsWith('modules/') && legacyMinifiedModules.has(path.slice('modules/'.length, -'.js'.length)));
}

function modernSource(path) {
    return modernBundle.test(path) && !modernSourceExceptions.test(path);
}

function coreReleaseCodeCohorts(channel) {
    const zip = channel === 'zip';
    const root = zip ? 'code/' : '';
    const pin = compiledPins[channel];

    function codeCohort(id, prefix, sourcePrefix, evidence, matches) {
        const indexedPrefix = root + prefix;
        return {
            id,
            ...release,
            paths: [{ indexedPrefix, sourcePrefix }],
            ...evidence,
            matches: path => path.startsWith(indexedPrefix) && matches(path.slice(indexedPrefix.length))
        };
    }

    function sourceOrMap(path, matches) {
        return (path.endsWith('.src.js') || (zip && path.endsWith('.js.map'))) &&
            matches(path.replace(/\.src\.js$|\.js\.map$/u, '.js'));
    }
    function minified(path, matches) {
        return path.endsWith('.js') && !path.endsWith('.src.js') && matches(path);
    }
    return [
        codeCohort('compiled-modern-esm', 'es-modules/', 'ts/', {
            transform: 'TypeScript 5.9.3 with the release TS configuration, replacing product version, date and name in the emitted JavaScript.',
            ...pin.modern
        }, path => path.endsWith('.js')),
        ...(pin.legacy ? [codeCohort('compiled-es5-esm', 'es5/es-modules/', 'ts/', {
            transform: 'Byte-identical output from TypeScript 5.9.3 and the release ES5 TS configuration.',
            ...pin.legacy
        }, path => path.endsWith('.js'))] : []),
        {
            id: 'locale-bundles',
            ...release,
            paths: (zip ? ['', 'esm/', 'es5/'] : ['', 'esm/']).map(layout => ({
                indexedPrefix: root + layout + 'i18n/', sourcePrefix: 'ts/masters/i18n/'
            })),
            transform: 'Release locale setOptions tables match the compiled tag sources in the bundle wrappers. SWC replay matches emitted JavaScript and shipped maps.',
            ...pin.locales,
            matches: path => path.startsWith(root) && localeBundle.test(path.slice(root.length))
        },
        codeCohort('esm-product-shims', 'esm/', 'ts/masters/', {
            transform: 'Release ESM product shims import the expected sibling chart files. SWC replay matches emitted JavaScript and shipped maps.',
            ...pin.shims
        }, path => esmShim.test(path)),
        codeCohort('webpack-modern-sources', '', 'ts/masters/', {
            files: zip ? 468 : 282,
            sha256: zip ? '1e740b6b1583d7fbf3676ad40a56de5c0127ca7be3753baa2cb6fa1bcb5ca848' :
                '4ea1c57627bedc3319ae0851bee9300098cb6356b98cea4a5028a4f59be77aa5',
            transform: zip ? `${webpack} ${minification} Source bundles and their maps reproduced byte for byte.` : webpack
        }, path => sourceOrMap(path, modernSource)),
        codeCohort('webpack-modern-minified', '', 'ts/masters/', {
            files: zip ? 240 : 288,
            sha256: zip ? 'd213642bbafd20bff37f54e8f4bab32d11f5fe3bdbc7d66be81783e4febcc096' :
                '864f068485b42dc56dd4dccef14ede209d0eec233da19bed349d43c3b344f57b',
            transform: `${webpack} ${minification}`
        }, path => minified(path, value => modernBundle.test(value))),
        ...(zip ? [
            codeCohort('webpack-es5-sources', 'es5/', 'ts/masters/', {
                files: 20,
                sha256: 'd91abfe71e1e38e956311e1421eab9798d1b180d2d6a7c3ee1abf960faa4ca43',
                transform: `${webpack} ${minification} ES5 source bundles and their maps reproduced byte for byte.`
            }, path => sourceOrMap(path, value => legacySources.test(value))),
            codeCohort('webpack-es5-minified', 'es5/', 'ts/masters/', {
                files: 34,
                sha256: '442ab27f1155d4958fc2b488fe8b59cb93998783d387b5798c5eef9f76076d79',
                transform: `${webpack} ${minification}`
            }, path => minified(path, legacyMinified)),
            codeCohort('webpack-es5-structural-ancestry', 'es5/', 'ts/', {
                files: 130,
                sha256: '3496a96c6621009e20f3ce728fd2941efc28c4ccc2a8659e3891e7c3e6eb9852',
                transform: es5Ancestry
            }, path => legacySourceBundle.test(path) && !legacyIconSources.test(path) &&
                !legacySources.test(path.replace(/\.src\.js$/u, '.js'))),
            codeCohort('webpack-es5-icon-discrepancy', 'es5/', 'ts/', {
                files: 3,
                sha256: '56d73b8e0af2687547ba7af8ae3cc3c6167197c1a922cee383bd0b9b9825a707',
                transform: `${es5Ancestry} The shipped popup icon CSS value also omits the closing parenthesis from tagged BaseFormUtils.ts.`
            }, path => legacyIconSources.test(path)),
            codeCohort('webpack-es5-polyfills', 'es5/polyfills.js', 'ts/masters-es5/polyfills.ts', {
                files: 1,
                sha256: '40907ea361e1863074351247359cf1669b82b289263f21fb96aa98d6a5e48210',
                transform: webpack
            }, path => path === '')
        ] : [])
    ];
}

export function verifyFileCohorts(files, definitions) {
    const verified = [];
    const unavailable = [];
    for (const { matches, ...evidence } of definitions) {
        const members = files.filter(([path]) => matches(path)).sort(([left], [right]) => (left < right ? -1 : Number(left > right)));
        const sha256 = createHash('sha256').update(JSON.stringify(members) + '\n').digest('hex');
        if (members.length === evidence.files && sha256 === evidence.sha256) {
            verified.push(evidence);
        } else {
            unavailable.push({
                id: evidence.id,
                expectedFiles: evidence.files,
                expectedSha256: evidence.sha256,
                observedFiles: members.length,
                observedSha256: sha256
            });
        }
    }
    return { verified, unavailable };
}

export function coreFileProvenance(channel, files) {
    const definitions = [...cohorts[channel], ...coreReleaseCodeCohorts(channel)];
    const summary = verifyFileCohorts(files, definitions);
    const ids = new Set(summary.verified.map(({ id }) => id));
    const verifiedDefinitions = definitions.filter(({ id }) => ids.has(id));
    const verifiedMembers = new Set(files.map(([path]) => path)
        .filter(path => verifiedDefinitions.some(({ matches }) => matches(path))));
    const externalReferences = summary.verified.map(evidence => {
        const paths = evidence.paths.map(({ indexedPrefix, sourcePrefix }) =>
            `${indexedPrefix || '(root)'} -> ${sourcePrefix || '(root)'}`).join(', ');
        return {
            type: 'vcs',
            url: `${evidence.repository}/tree/${evidence.revision}`,
            comment: `Verified ${evidence.id} cohort of ${evidence.files} files. ` +
                `Indexed-to-source path prefixes ${paths}. Transform ${evidence.transform}. ` +
                `Output cohort SHA-256 ${evidence.sha256}.`
        };
    });
    return { summary, externalReferences, verifiedMembers };
}

// These are the verified source and minified members in the Core 13.1.1 ZIP.
// Tag compilation produces an additional closing parenthesis in the CSS value.
const legacyIconMembers = new Set([
    'f5930bec527b04d1ca5c19ce8d5e1e0e6c840ecffd8e45f6e19d7e8f4b339885',
    '1e9e6e5d4e4ac1b5c10ea41d8b04052c5689d047be93c8c7b42bcb6cccda3c62',
    '795b69df39c2c674bddee7637901da60f104c985e3356c72eda10880e8da53b1',
    '8f2aa7f2f405ba1593818456615337c29267167599a517634df11a6563538575',
    '3848ca05bb9f58a29951af96be4c86feee00debb733501e3256c3d72737ac331',
    'c9c9ecf84f73cfb56d3cc4738dadbb14e5702b1d7259658da67b23110b37505a'
]);

export function recordLegacyIconDifference(components) {
    for (const component of components) {
        if (component.hashes?.some(hash => hash.alg === 'SHA-256' && legacyIconMembers.has(hash.content))) {
            (component.properties ??= []).push({
                name: 'highcharts:release-source:discrepancy',
                value: 'The ES5 icon URL string omits the closing parenthesis emitted by the tagged BaseFormUtils.ts source.'
            });
        }
    }
}
