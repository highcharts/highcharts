/*
 * Copyright (C) Highsoft AS
 */

const repository = 'https://github.com/highcharts/highcharts';
const revision = '81b13135ebaf3a2bedc9383b7f4aa84bde77eda6';
const modernBundle = /^(?:esm\/)?(?:(?:i18n|indicators|modules|themes)\/)?[^/]+\.js$/u;
const modernSourceExceptions = /^(?:esm\/)?modules\/(?:annotations(?:-advanced)?|drilldown)\.js$/u;
const legacySources = /^(?:i18n\/(?:fr-FR|nb-NO|zh-CN)|modules\/arrow-symbols|themes\/(?:avocado|dark-unica|grid-light|high-contrast|sand-signika|sunset))\.js$/u;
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

function legacyMinified(path) {
    return legacySources.test(path) || path === 'themes/adaptive.js' ||
        (path.startsWith('modules/') && legacyMinifiedModules.has(path.slice('modules/'.length, -'.js'.length)));
}

function modernSource(path) {
    return modernBundle.test(path) && !modernSourceExceptions.test(path);
}

/**
 * File cohorts independently reproduced from the tagged source and locked tools.
 * @param {string} channel Published archive channel.
 * @return {Array<object>} File cohort definitions.
 */
export function coreWebpackCohorts(channel) {
    const zip = channel === 'zip';
    const root = zip ? 'code/' : '';
    function make(id, prefix, sourcePrefix, files, sha256, transform, matches) {
        const indexedPrefix = root + prefix;
        return {
            id,
            repository,
            revision,
            paths: [{ indexedPrefix, sourcePrefix }],
            files,
            sha256,
            transform,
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
        make('webpack-modern-sources', '', 'ts/masters/',
            zip ? 468 : 282,
            zip ? '1e740b6b1583d7fbf3676ad40a56de5c0127ca7be3753baa2cb6fa1bcb5ca848' :
                '4ea1c57627bedc3319ae0851bee9300098cb6356b98cea4a5028a4f59be77aa5',
            zip ? `${webpack} ${minification} Source bundles and their maps reproduced byte for byte.` : webpack,
            path => sourceOrMap(path, modernSource)),
        make('webpack-modern-minified', '', 'ts/masters/',
            zip ? 240 : 288,
            zip ? 'd213642bbafd20bff37f54e8f4bab32d11f5fe3bdbc7d66be81783e4febcc096' :
                '864f068485b42dc56dd4dccef14ede209d0eec233da19bed349d43c3b344f57b',
            `${webpack} ${minification}`, path => minified(path, value => modernBundle.test(value))),
        ...(zip ? [
            make('webpack-es5-sources', 'es5/', 'ts/masters/', 20,
                'd91abfe71e1e38e956311e1421eab9798d1b180d2d6a7c3ee1abf960faa4ca43',
                `${webpack} ${minification} ES5 source bundles and their maps reproduced byte for byte.`,
                path => sourceOrMap(path, value => legacySources.test(value))),
            make('webpack-es5-minified', 'es5/', 'ts/masters/', 34,
                '442ab27f1155d4958fc2b488fe8b59cb93998783d387b5798c5eef9f76076d79',
                `${webpack} ${minification}`, path => minified(path, legacyMinified)),
            make('webpack-es5-polyfills', 'es5/polyfills.js', 'ts/masters-es5/polyfills.ts', 1,
                '40907ea361e1863074351247359cf1669b82b289263f21fb96aa98d6a5e48210',
                webpack, path => path === '')
        ] : [])
    ];
}
