import assert from 'node:assert/strict';
import test from 'node:test';
import mastersLoader from '../webpacks/plugins/MastersLoader.mjs';

test('MastersLoader reports the original options error exactly once', () => {
    const error = new Error('Invalid loader options');
    const errors = [];

    mastersLoader.call({
        async() {
            return err => errors.push(err);
        },
        getOptions() {
            throw error;
        }
    }, '');

    assert.equal(errors.length, 1);
    assert.equal(errors[0], error);
});

test('MastersLoader lets webpack callback errors propagate without retrying', () => {
    const failure = new Error('Downstream failure');
    const header = '// SPDX-License-Identifier: LicenseRef-Highcharts';

    for (const content of [header, '']) {
        const calls = [];
        assert.throws(() => mastersLoader.call({
            resourcePath: 'masters/example.js',
            getOptions: () => ({}),
            async() {
                return (...args) => {
                    calls.push(args);
                    throw failure;
                };
            }
        }, content), error => error === failure);

        assert.equal(calls.length, 1);
        const [error, result] = calls[0];
        if (content) {
            assert.equal(error, null);
            assert.equal(result, content);
        } else {
            assert.match(error.message, /First line must be/u);
        }
    }
});
