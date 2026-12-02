import { describe, it } from 'node:test';
import { deepStrictEqual, strictEqual } from 'node:assert';

import type { AnyRecord } from '../../../../../../ts/Shared/Types';

import {
    buildUrl
} from '../../../../../../ts/Grid/Pro/Data/DataSourceHelper.js';

const TEMPLATE =
    'https://api.example.com/data?q={filter}&page={page}&token=SECRET';

function stateWithCondition(condition: AnyRecord): AnyRecord {
    return {
        offset: 0,
        limit: 50,
        query: {
            filtering: { modifier: { options: { condition } } },
            sorting: {}
        }
    };
}

function stateWithFilter(value: string): AnyRecord {
    return stateWithCondition({
        operator: 'contains',
        columnId: 'product',
        value
    });
}

function params(url: string): Array<[string, string]> {
    return [...new URL(url).searchParams.entries()];
}

function filterValue(url: string): unknown {
    const q = new URL(url).searchParams.get('q') || '{}';
    return (JSON.parse(q).columns || [])[0]?.value;
}

describe('buildUrl', () => {

    it('keeps a filter containing & or # inside its own parameter', () => {
        for (const typed of [
            'AT&T', 'C#', 'a&admin=true', 'a#', 'a&limit=999999', 'a b/c?d'
        ]) {
            const url = buildUrl(
                { urlTemplate: TEMPLATE } as AnyRecord,
                stateWithFilter(typed) as AnyRecord
            );

            strictEqual(
                filterValue(url),
                typed,
                `"${typed}" should survive the round trip`
            );
            deepStrictEqual(
                params(url).map(([key]): string => key),
                ['q', 'page', 'token'],
                `"${typed}" should not add or cut parameters`
            );
        }
    });

    it('maps set conditions and never drops a negation', () => {
        const url = buildUrl(
            { urlTemplate: TEMPLATE } as AnyRecord,
            stateWithCondition({
                operator: 'and',
                conditions: [{
                    operator: 'in',
                    columnId: 'country',
                    value: ['NO', null]
                }, {
                    operator: 'not',
                    condition: {
                        operator: 'in',
                        columnId: 'city',
                        value: ['Oslo']
                    }
                }, {
                    operator: 'not',
                    condition: {
                        operator: 'endsWith',
                        columnId: 'product',
                        value: 'Pro'
                    }
                }]
            })
        );

        deepStrictEqual(
            JSON.parse(new URL(url).searchParams.get('q') || '{}').columns,
            [
                { id: 'country', condition: 'anyOf', value: ['NO', null] },
                { id: 'city', condition: 'noneOf', value: ['Oslo'] },
                { id: 'product', condition: 'notEndsWith', value: 'Pro' }
            ]
        );
    });

    it('nests the groups with another logic than their parent', () => {
        const city = (value: unknown): AnyRecord => ({
            operator: '===',
            columnId: 'city',
            value
        });
        const url = buildUrl(
            { urlTemplate: TEMPLATE } as AnyRecord,
            stateWithCondition({
                operator: 'and',
                conditions: [{
                    operator: 'and',
                    conditions: [city('Oslo'), {
                        operator: 'or',
                        conditions: [city('Bergen')]
                    }]
                }, {
                    operator: 'or',
                    conditions: [{
                        operator: 'in',
                        columnId: 'city',
                        value: ['Oslo']
                    }, {
                        operator: 'and',
                        conditions: [city('Bergen'), city(null)]
                    }, {
                        operator: 'or',
                        conditions: []
                    }]
                }]
            })
        );

        deepStrictEqual(
            JSON.parse(new URL(url).searchParams.get('q') || '{}').columns,
            [
                { id: 'city', condition: 'equals', value: 'Oslo' },
                { id: 'city', condition: 'equals', value: 'Bergen' },
                {
                    logic: 'or',
                    columns: [
                        { id: 'city', condition: 'anyOf', value: ['Oslo'] },
                        {
                            logic: 'and',
                            columns: [
                                {
                                    id: 'city',
                                    condition: 'equals',
                                    value: 'Bergen'
                                },
                                { id: 'city', condition: 'equals', value: null }
                            ]
                        }
                    ]
                }
            ]
        );
    });

    it('omits an empty parameter, and keeps it when asked to', () => {
        const noFilter = {
            offset: 0,
            limit: 25,
            query: { filtering: {}, sorting: {} }
        } as AnyRecord;
        const template =
            'https://api.example.com/d?page={page}&q={filter}&size={pageSize}';

        strictEqual(
            buildUrl({ urlTemplate: template } as AnyRecord, noFilter),
            'https://api.example.com/d?page=1&size=25'
        );
        strictEqual(
            buildUrl(
                { urlTemplate: template, omitEmpty: false } as AnyRecord,
                noFilter
            ),
            'https://api.example.com/d?page=1&q=&size=25'
        );
    });
});
