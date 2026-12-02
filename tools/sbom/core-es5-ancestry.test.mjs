/*
 * Copyright (C) Highsoft AS
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareLegacySources, compilerExtendsAstSha256 } from './core-es5-ancestry.mjs';

const sample = 'code/es5/modules/sample.src.js';
const icon = 'code/es5/modules/stock-tools.src.js';

function compare(rebuilt, released, path = sample) {
    return compareLegacySources(path, Buffer.from(rebuilt), Buffer.from(released));
}

test('keeps literal tokens, identifier values and operand order', () => {
    assert.equal(compare('var x = "a";', 'var x="a";').level, 'formatting');
    assert(compare('var x = "a";', 'var x="b";').error);
    assert(compare('"use strict";', String.raw`"use \x73trict";`).error);
    const tag = 'var x = "".concat(start, ":").concat(end);';
    assert.equal(compare(tag, 'var x = "" + start + ":".concat(end);').level, 'strings');
    assert(compare(tag, 'var x = "" + end + ":".concat(start);').error);
    assert(compare('var x = "".concat(a, b);', 'var x = "".concat(a + b);').error);
    assert(compare('var x = "".concat(a, b);', 'var x = "".concat(a, c);').error);
    assert(compare('var x = value.concat(a);', 'var x = value + a;').error);
});

test('records only the exact popup icon assignment at an allowlisted path', () => {
    const tag = String.raw`iconString = "url(\"".concat(iconsURL).concat(iconName, "\")");`;
    const shipped = String.raw`iconString = "url(\"".concat(iconsURL + iconName + "\"");`;
    assert(compare(tag, shipped).error);
    const result = compare(tag, shipped, icon);
    assert.equal(result.level, 'icon-discrepancy');
    assert.equal(result.iconDifference.rebuilt, tag);
    assert.equal(result.iconDifference.released, shipped);
    assert(compare(tag, shipped.replace('iconName', 'otherName'), icon).error);
    assert.throws(() => compare(tag + tag, shipped + shipped, icon));
});

test('accepts only the two pinned TypeScript helper initializer bodies', () => {
    const older = `var __extends = (undefined && undefined.__extends) || (function () {
        var extendStatics = function (d, b) {
            extendStatics = Object.setPrototypeOf ||
                ({ __proto__: [] } instanceof Array && function (d, b) { d.__proto__ = b; }) ||
                function (d, b) { for (var p in b) if (b.hasOwnProperty(p)) d[p] = b[p]; };
            return extendStatics(d, b);
        };
        return function (d, b) {
            extendStatics(d, b);
            function __() { this.constructor = d; }
            d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
        };
    })();`;
    const newer = older
        .replace('b.hasOwnProperty(p)', 'Object.prototype.hasOwnProperty.call(b, p)')
        .replace(
            '            extendStatics(d, b);',
            '            if (typeof b !== "function" && b !== null)\n' +
            '                throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");\n' +
            '            extendStatics(d, b);'
        );
    assert.equal(compilerExtendsAstSha256(older), '4d0ff7ce2a1f6a99c6bc0436b62484aa598972f226bf4944722904370ebcdb28');
    assert.equal(compilerExtendsAstSha256(newer), '1a563fdcaf269aadb0ed709775635e36b1e7b0296cfe573fd481022bf910b2e5');
    const evidence = compare(newer, older);
    assert.deepEqual(evidence.helpers, [{ binding: '__extends', rebuilt: '5.9.3', released: '3.9.10' }]);
    assert(compare(newer, older.replace('Object.create(b)', 'Object.create(d)')).error);
    assert(compare(newer, older.replace('var __extends', 'var changed')).error);
});
