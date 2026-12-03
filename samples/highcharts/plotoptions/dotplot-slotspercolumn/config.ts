import type {
    SampleGeneratorConfig
} from '../../../../tools/sample-generator/generator-config.d.ts';

export default {
    controls: [{
        path: 'plotOptions.dotplot.slotsPerColumn',
        value: 3,
        min: 1,
        max: 6,
        step: 1
    }, {
        path: 'yAxis.max',
        value: 50,
        min: 50,
        max: 100,
        step: 5
    }, {
        path: 'plotOptions.dotplot.groupPadding',
        value: 0.2,
        min: 0,
        max: 0.2,
        step: 0.05
    }, {
        path: 'plotOptions.dotplot.pointPadding',
        value: 0.1,
        min: 0,
        max: 0.1,
        step: 0.05
    }],
    controlsDescription: 'A row of dots has to fit the width of the ' +
        'column, so above a certain number of slots the series keeps the ' +
        'ones that fit and leaves out the rest. Raising the axis maximum ' +
        'makes every unit shorter, and lowering the paddings gives the ' +
        'column more of its category, so both let more dots share a row.',
    modules: ['modules/dotplot'],
    chartOptionsExtra: {
        chart: {
            type: 'dotplot'
        },
        title: {
            text: 'Items sold per month'
        },
        xAxis: {
            categories: ['January', 'February', 'March', 'April']
        },
        yAxis: {
            title: {
                text: 'Items'
            }
        },
        legend: {
            enabled: false
        },
        plotOptions: {
            dotplot: {
                itemPadding: 0.05
            }
        },
        series: [{
            name: 'Items sold',
            data: [30, 38, 45, 33]
        }]
    },
    details: {
        name: 'Dots per row in a dot plot',
        authors: ['Anna Wiśniowska']
    }
} satisfies SampleGeneratorConfig;
