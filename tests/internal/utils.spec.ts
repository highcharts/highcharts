import { test, expect } from '~/fixtures.ts';
import { getKarmaScripts, getSample } from '~/utils.ts';
import { requestsSonification } from '~/qunit/sample.ts';

test('QUnit selects sonification by the requested script pathname', () => {
    const unrelated = '/loader.js?next=/modules/sonification.js';
    expect(requestsSonification(`<script src="${unrelated}"></script>`))
        .toBe(false);
    expect(requestsSonification('', ['/info#/modules/sonification.js']))
        .toBe(false);
    expect(requestsSonification(
        '<script src="../modules/sonific&#97;tion.js "></script>'
    )).toBe(true);
    expect(requestsSonification('', ['modules/sonification.src.js?rev=2']))
        .toBe(true);
});

test('Karma scripts', async () => {
    const scripts = await getKarmaScripts();
    expect(scripts).toContain('code/highcharts.src.js');
});

test.describe('Demo folder assembly', () =>{
    test('demo.js', () => {
        const demoPath = 'samples/highcharts/demo/line-chart';
        const demo = getSample(demoPath);

        expect(demo).toHaveProperty('script');
        expect(demo).toHaveProperty('html');
        expect(demo).toHaveProperty('details');
        expect(demo).toHaveProperty('css');
    });
});
