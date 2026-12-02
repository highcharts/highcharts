/*
 * Copyright (C) Highsoft AS
 */

import { coreWebpackCohorts } from './core-webpack-provenance.mjs';

const repository = 'https://github.com/highcharts/highcharts';
const revision = '81b13135ebaf3a2bedc9383b7f4aa84bde77eda6';
const localeBundle = /^(?:(?:es5|esm)\/)?i18n\/(?:fr-FR|nb-NO|zh-CN)(?:\.src)?\.js(?:\.map)?$/u;
const esmShim = /^esm\/(?:highstock|highmaps|highcharts-gantt)(?:\.src)?\.js(?:\.map)?$/u;

const pins = {
    npm: {
        modern: [1058, 'b1d864cf7d55da9ba2045f31a484477a7b332e02b8e9d2d4683fae3ba66817b5'],
        locales: [12, '1df4507d94019ebecdaed1af06a240c26d5bb26e742e49a2faff3e183039d7ae'],
        shims: [6, '94e261a356a72feac9bdbf75dbbe7d625b921608c64f3b99b5e6ec626881c128']
    },
    zip: {
        modern: [1009, '924ba0c50d4f81903ccdd4e492500104dce57368bc3bfae3d17d85d4696af127'],
        legacy: [1058, '648d1d1f85595ab7a24a5e9f992e8474aac37eb114c4dba8ae4e69d9d79828fe'],
        locales: [27, 'c5586eac8600ed725fd63978f6c540d22da3ae8401c4d8343446d3f30703898c'],
        shims: [9, '4cfc8ebe6dcb9ed8f3290bd60f9460882ff3df84c2750bbc3604e1eefbd831db']
    }
};

/**
 * Cohorts witnessed against the release tag's compiler and exact map replays.
 * @param {string} channel Published archive channel.
 * @return {Array<object>} Release code cohort definitions.
 */
export function coreReleaseCodeCohorts(channel) {
    const prefix = channel === 'zip' ? 'code/' : '';
    function releaseCohort(id, pin, indexedPrefix, sourcePrefix, transform, matches) {
        return {
            id,
            repository,
            revision,
            paths: [{ indexedPrefix: prefix + indexedPrefix, sourcePrefix }],
            transform,
            files: pin[0],
            sha256: pin[1],
            matches: path => path.startsWith(prefix) && matches(path.slice(prefix.length))
        };
    }
    const pin = pins[channel];
    return [
        releaseCohort('compiled-modern-esm', pin.modern, 'es-modules/', 'ts/',
            'TypeScript 5.9.3 with the release TS configuration, replacing product version, date and name in the emitted JavaScript.',
            path => path.startsWith('es-modules/') && path.endsWith('.js')),
        ...(pin.legacy ? [releaseCohort('compiled-es5-esm', pin.legacy, 'es5/es-modules/', 'ts/',
            'Byte-identical output from TypeScript 5.9.3 and the release ES5 TS configuration.',
            path => path.startsWith('es5/es-modules/') && path.endsWith('.js'))] : []),
        {
            ...releaseCohort('locale-bundles', pin.locales, 'i18n/', 'ts/masters/i18n/',
                'Release locale setOptions tables match the compiled tag sources in the bundle wrappers. SWC replay matches emitted JavaScript and shipped maps.',
                path => localeBundle.test(path)),
            paths: (channel === 'zip' ? ['', 'esm/', 'es5/'] : ['', 'esm/']).map(layout => ({
                indexedPrefix: prefix + layout + 'i18n/', sourcePrefix: 'ts/masters/i18n/'
            }))
        },
        releaseCohort('esm-product-shims', pin.shims, 'esm/', 'ts/masters/',
            'Release ESM product shims import the expected sibling chart files. SWC replay matches emitted JavaScript and shipped maps.',
            path => esmShim.test(path)),
        ...coreWebpackCohorts(channel)
    ];
}
