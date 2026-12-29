import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/* *
 *
 *  Constants
 *
 * */

const SERIES_DIR = join(__dirname, '..', '..', '..', 'ts', 'Series', 'GPULine');

/* *
 *
 *  Functions
 *
 * */

function read(name: string): string {
    return readFileSync(join(SERIES_DIR, name), 'utf8');
}

/** Properties an interface excludes by narrowing them to `undefined`. */
function excludedByType(source: string, iface: string): Array<string> {
    const body = source.split(`export interface ${iface} `)[1];

    expect(body, `${iface} is declared`).toBeTruthy();

    return [...body.split('\n}')[0].matchAll(/^\s+(\w+)\?: undefined;/gmu)]
        .map((match): string => match[1])
        .sort();
}

/** The `@exclude` list of the doclet that the given tag closes. */
function excludedByDoclet(source: string, tag: string): Array<string> {
    const at = source.indexOf(`${tag}\n`);

    expect(at, `a doclet closed by ${tag}`).toBeGreaterThan(-1);

    const doclet = source.slice(
            source.lastIndexOf('/**', at),
            source.indexOf('*/', at)
        ),
        list = doclet.match(/@exclude\s+([\s\S]*?)\n\s*\*\s*@/u);

    if (!list) {
        throw new Error(`No @exclude list on the doclet of ${tag}`);
    }

    return list[1]
        .replace(/\n\s*\*/gu, ' ')
        .split(',')
        .map((name): string => name.trim())
        .filter(Boolean)
        .sort();
}

/* *
 *
 *  Tests
 *
 * */

/**
 * The GPU series states what it cannot draw in two places: the options
 * interface drops the option, and the defaults doclet excludes it from
 * the API reference. Nothing makes the two agree, so this does.
 *
 * Reads the sources rather than a build, so it needs no browser and no
 * generated artifact.
 */
test.describe('GPU series options', () => {

    const options = read('GPULineSeriesOptions.ts'),
        defaults = read('GPULineSeriesDefaults.ts');

    test('exclude the same options as plotOptions.gpuline documents', () => {
        expect(
            excludedByDoclet(defaults, '@optionparent plotOptions.gpuline')
        ).toEqual(excludedByType(options, 'GPULineSeriesOptions'));
    });

    test('exclude the same options as series.gpuline documents', () => {
        expect(
            excludedByDoclet(defaults, '@apioption series.gpuline')
        ).toEqual(excludedByType(options, 'GPULineSeriesOptions'));
    });

    test('exclude something in the first place', () => {
        expect(
            excludedByType(options, 'GPULineSeriesOptions').length
        ).toBeGreaterThan(0);
    });

    test('narrow a zone to a color and a value', () => {
        expect(
            excludedByType(options, 'GPULineSeriesZonesOptions')
        ).toEqual(['dashStyle', 'fillColor']);
    });

});
