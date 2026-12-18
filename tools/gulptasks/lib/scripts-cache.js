/*
 * Copyright (C) Highsoft AS
 */

const { createHash } = require('node:crypto');
const { readFileSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const compiler = require('../../libs/typescript.js');

const COMPILER_INPUTS = [
    'package.json',
    'package-lock.json',
    '.npmrc',
    'tools/libs/typescript.js',
    'tools/gulptasks/scripts-ts.js',
    'tools/gulptasks/scripts-es5.js',
    'tools/gulptasks/scripts-watch.js'
];

/**
 * Captures the selected build mode and compiler inputs by content.
 *
 * @param {string} root Repository root
 * @param {string} product Product being built
 * @param {boolean} assembler Whether to build with the assembler
 * @return {{mode: string, nativeVersion: string|null, legacyVersion: string|null, routingHash: string}}
 * Compiler input record
 */
function getBuildInputs(root, product, assembler = false) {
    const hash = createHash('sha256');

    for (const file of COMPILER_INPUTS) {
        hash.update(createHash('sha256').update(readFileSync(join(root, file))).digest());
    }

    return {
        mode: assembler ? 'assembler' : 'webpack',
        nativeVersion: product === 'Highcharts' && assembler ?
            null : compiler.getCompiler().version,
        legacyVersion: product === 'Highcharts' || assembler ?
            compiler.getCompiler(true).version : null,
        routingHash: hash.digest('hex')
    };
}

function getCachePath(root, product) {
    return join(root, 'node_modules', `_gulptasks_scripts_${product}.json`);
}

/**
 * Reads the last successful record for a product.
 *
 * @param {string} root Repository root
 * @param {string} product Product being built
 * @return {{inputs: ReturnType<typeof getBuildInputs>, hashes: string[]} | null}
 * Cached build record
 */
function readBuildCache(root, product) {
    try {
        return JSON.parse(readFileSync(getCachePath(root, product), 'utf8'));
    } catch {
        return null;
    }
}

function forgetBuild(root, product) {
    rmSync(getCachePath(root, product), { force: true });
}

function rememberBuild(root, product, record) {
    writeFileSync(getCachePath(root, product), JSON.stringify(record));
}

function hasMatchingBuildInputs(record, inputs) {
    return record?.inputs?.mode === inputs.mode &&
        record.inputs.nativeVersion === inputs.nativeVersion &&
        record.inputs.legacyVersion === inputs.legacyVersion &&
        record.inputs.routingHash === inputs.routingHash;
}

module.exports = {
    forgetBuild,
    getBuildInputs,
    hasMatchingBuildInputs,
    readBuildCache,
    rememberBuild
};
