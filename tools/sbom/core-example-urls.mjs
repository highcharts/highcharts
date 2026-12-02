/*
 * Copyright (C) Highsoft AS
 */

const locales = 'https://code.highcharts.com/i18n/';
const dataCdn = 'https://cdn.jsdelivr.net/gh/';
const finance = dataCdn + 'datasets/s-and-p-500-companies-financials';
const weatherSymbols = dataCdn + 'nrkno/yr-weather-symbols@8.0.1/dist/svg/';

// These routes were traced in the exact published Core 13.1.1 pages.
// An expression or caller digest change keeps the original static analysis.
const pinnedPages = {
    'examples/violin-plot/index.html': {
        digest: '7fc2045eebe3fd9b811835786e8e32eebd2385c240b18fe2473911d7c14f7573',
        routes: [{
            kind: 'fetch',
            expression: 'dataURL',
            resolution: 'inline-constant',
            urls: [dataCdn + 'highcharts/highcharts@ef9afb0d0/samples/data/olympic-female-heights-2024.csv']
        }]
    },
    'examples/treemap-large-dataset/index.html': {
        digest: '3eaf35134e474db15eee2eccfa9bb8dd7c2088f2f76b2ac7dd08661c78c2b464',
        routes: [{
            kind: 'fetch',
            expression: 'url',
            resolution: 'literal-call-arguments',
            urls: ['67dd99e', '9f63bc5'].map(revision => finance + '@' + revision + '/data/constituents-financials.csv')
        }]
    },
    'examples/i18n/index.html': {
        digest: '54e614c834c4d9621ace99f628cc7a68e32f8c0dc9c53ccc76959c40748c86af',
        routes: [{
            kind: 'fetch',
            expression: 'src',
            resolution: 'shipped-select-options',
            urls: ['zh-CN', 'lang', 'fr-FR', 'nb-NO'].map(locale => locales + locale + '.json'),
            dynamic: { activation: 'The change handler reads the selector value at runtime.' }
        }]
    },
    'examples/live-data/index.html': {
        digest: 'a80f43c247785888f2c42eb17845727a9f6bef7188cbe968fe2c6d1327df39f5',
        routes: [{
            kind: 'csv-source',
            expression: 'urlInput.value',
            resolution: 'default',
            urls: ['https://demo-live-data.highcharts.com/time-data.csv'],
            activation: 'The page initializes the editable URL input before creating the first chart.',
            dynamic: { activation: 'The chart reads the editable URL input on subsequent changes.' }
        }]
    },
    'examples/combo-meteogram/index.html': {
        digest: '347cc10bc3a891b639d9f1fb22f0f09e5cd69ac6f329e51216fe5073156cb7a9',
        routes: [{
            kind: 'ajax',
            expression: 'url',
            resolution: 'default',
            urls: ['https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=51.50853&lon=-0.12574&altitude=25'],
            activation: 'The page uses this URL when location.hash is empty.',
            dynamic: { activation: 'A nonempty location.hash overrides the default weather data URL.' }
        }, {
            kind: 'chart-image',
            expression: '\'https://cdn.jsdelivr.net/gh/nrkno/yr-weather-symbols\' +\n' +
                '                            `@8.0.1/dist/svg/${icon}.svg`',
            dynamic: {
                urlTemplate: weatherSymbols + '{icon}.svg',
                activation: 'The fetched forecast and the shipped symbol dictionary select the SVG name.'
            }
        }]
    },
    'examples/combo-timeline/index.html': {
        digest: 'fc0aa88b260a0f24aad4e2e788bcb6c0ee5e2720230d562ddbc84c36c989521f',
        routes: [{
            kind: 'chart-image',
            expression: '\'https://www.highcharts.com/images/employees2014/\' +\n' +
                '                            point.image +\n                            \'.jpg\'',
            dynamic: {
                urlTemplate: 'https://www.highcharts.com/images/employees2014/{point.image}.jpg',
                activation: 'A point image value supplies the JPEG name.'
            }
        }]
    }
};

export function pinnedExampleReferences(path, digest, references) {
    const evidence = pinnedPages[path];
    if (!evidence || evidence.digest !== digest) {
        return references;
    }
    return references.flatMap(reference => {
        if (reference.status !== 'dynamic' || reference.source !== path || reference.script !== 1) {
            return [reference];
        }
        const route = evidence.routes.find(({ kind, expression }) =>
            reference.kind === kind && reference.expression === expression);
        if (!route) {
            return [reference];
        }
        const { urls = [], resolution, activation, dynamic } = route;
        return [
            ...urls.map(url => ({
                ...reference,
                status: 'external',
                reference: url,
                url,
                resolution,
                ...(activation && { activation })
            })),
            ...(dynamic ? [{ ...reference, ...dynamic }] : [])
        ];
    });
}
