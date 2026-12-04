/*
 * Copyright (C) Highsoft AS
 */

const swc = require('@swc/core');

/**
 * Reproduce the compiled bundle and the SWC coordinates before postprocessing.
 * @param {string} source Unminified bundle text.
 * @param {boolean} [isModule] Whether the bundle is an ES module.
 * @return {Promise<object>} Raw and emitted code and source-map strings.
 */
async function scriptsMinify(source, isModule = false) {
    const raw = await swc.minify(source, {
        compress: {},
        format: {
            comments: 'some'
        },
        mangle: true,
        module: isModule,
        sourceMap: true
    });
    return {
        raw,
        code: raw.code.replace('@license ', '').replace(/\.src\.js\b/gsu, '.js'),
        map: raw.map.replace(/\.src\.js\b/gsu, '.js')
    };
}

scriptsMinify.swcVersion = swc.version;

module.exports = scriptsMinify;
