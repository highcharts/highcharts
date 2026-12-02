/*
 * Copyright (C) Highsoft AS
 */

import { createHash } from 'node:crypto';
import { coreReleaseCodeCohorts } from './core-release-code-provenance.mjs';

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
