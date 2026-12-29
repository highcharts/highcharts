QUnit.test('Bubble legend ranges', function (assert) {
    var chart = Highcharts.chart('container', {
        legend: {
            bubbleLegend: {
                enabled: true
            }
        },

        series: [
            {
                type: 'bubble',
                data: [
                    [1, 1, 1],
                    [2, 2, 2]
                ]
            },
            {
                type: 'line',
                data: [2, 2, 2]
            }
        ]
    });

    assert.strictEqual(
        chart.legend.bubbleLegend.ranges.length === 3,
        true,
        'Correct number of ranges has been calculated'
    );

    assert.close(
        chart.legend.bubbleLegend.ranges[0].radius,
        chart.series[0].points[1].marker.radius,
        1,
        'Correct ranges sizes'
    );

    chart.series[0].points[0].remove();

    assert.strictEqual(
        chart.legend.bubbleLegend.ranges.length === 1,
        true,
        'Correct number of ranges after data change'
    );

    chart.legend.update({
        bubbleLegend: {
            ranges: [
                { value: 1 },
                { value: 2 },
                { value: 3 },
                { value: 4, color: 'red' }
            ]
        }
    });

    assert.strictEqual(
        chart.legend.bubbleLegend.ranges.length === 4 &&
            chart.legend.bubbleLegend.ranges[0].bubbleAttribs.fill === 'red',
        true,
        'Correct options and number of ranges after legend update'
    );

    chart.legend.update({
        bubbleLegend: {
            ranges: []
        }
    });

    assert.strictEqual(
        chart.legend.bubbleLegend.ranges.length === 1,
        true,
        'Correct number of ranges after changing the way of calculating'
    );
});

QUnit.test('Bubble legend ranges sizes', function (assert) {
    var chart = Highcharts.chart('container', {
        legend: {
            bubbleLegend: {
                enabled: true
            }
        },
        chart: {
            type: 'bubble',
            styledMode: true
        },
        series: [
            {
                data: [
                    [1, 1, 1],
                    [1, 2, 2]
                ]
            },
            {
                data: [[2, 1, 3]]
            },
            {
                data: [
                    [3, 1, 6],
                    [3, 2, 4]
                ]
            }
        ]
    });

    assert.close(
        chart.legend.bubbleLegend.ranges[0].radius,
        chart.series[2].points[0].marker.radius,
        1,
        'Correct ranges sizes with multiple bubble series'
    );

    chart.series[2].points[0].remove();

    assert.strictEqual(
        chart.legend.bubbleLegend.ranges[0].value === 4 &&
            chart.legend.bubbleLegend.ranges[2].value === 1,
        true,
        'Correct bubble legend values'
    );

    chart.series[0].setData([[1, 1, 100]]);

    assert.strictEqual(
        chart.legend.bubbleLegend.ranges[0].value === 100 &&
            chart.legend.bubbleLegend.ranges[2].value === 3,
        true,
        'Correct bubble legend values after setData'
    );

    assert.close(
        chart.legend.bubbleLegend.ranges[2].radius,
        chart.series[1].points[0].marker.radius,
        1,
        'Correct ranges sizes after setData'
    );

    chart.series[1].setData([[1, 1, -100]]);

    assert.strictEqual(
        chart.legend.bubbleLegend.symbols.bubbleItems.length === 2,
        true,
        'Correct bubble legend ranges with negative values'
    );

    chart.legend.update({
        bubbleLegend: {
            zThreshold: -100
        }
    });

    assert.strictEqual(
        chart.legend.bubbleLegend.ranges[2].value === -100,
        true,
        'Correct bubble legend ranges with zThreshold'
    );

    // #15359
    chart.series[0].update({
        colorIndex: 2
    });

    var bubbleLegendClass = chart.legend.bubbleLegend.symbols.bubbleItems[0]
        .element.classList[0];

    assert.strictEqual(
        bubbleLegendClass,
        'highcharts-color-2',
        'The colorIndex should be set. (#15359)'
    );
});

QUnit.test('Bubble legend on packedbubble series (#25794)', function (assert) {
    const chart = Highcharts.chart('container', {
        chart: {
            type: 'packedbubble'
        },
        legend: {
            bubbleLegend: {
                enabled: true
            }
        },
        series: [{
            name: 'Laptops',
            data: [42, 61, 80, 38]
        }, {
            name: 'Tablets',
            data: [10, 22, 27]
        }]
    });

    const bubbleLegend = chart.legend.bubbleLegend,
        ranges = bubbleLegend.ranges;

    assert.strictEqual(
        ranges.length,
        3,
        'Packed bubble legend should compute 3 auto ranges.'
    );
    assert.deepEqual(
        ranges.map(r => r.value),
        [80, 45, 10],
        'Auto ranges should match packed bubble value extremes.'
    );

    bubbleLegend.symbols.bubbleItems.forEach(circle => {
        const r = Number(circle.element.getAttribute('r')),
            cy = Number(circle.element.getAttribute('cy'));
        assert.ok(
            Number.isFinite(r) && r > 0,
            'Bubble legend circle radius should be a positive finite number.'
        );
        assert.ok(
            Number.isFinite(cy),
            'Bubble legend circle cy should be a finite number.'
        );
    });

    bubbleLegend.symbols.labels.forEach(label => {
        const y = Number(label.element.getAttribute('y'));
        assert.ok(
            Number.isFinite(y),
            'Bubble legend label y should be a finite number.'
        );
    });

    assert.close(
        ranges[0].radius,
        chart.series[0].points[2].marker.radius,
        1,
        'Largest bubble legend radius matches largest packed bubble.'
    );
    assert.close(
        ranges[2].radius,
        chart.series[1].points[0].marker.radius,
        1,
        'Smallest bubble legend radius matches smallest packed bubble.'
    );

    const items = chart.container.querySelectorAll('.highcharts-legend-item');
    assert.strictEqual(
        items.length,
        3,
        'Packed bubble legend renders one key item plus two series items.'
    );
    assert.ok(
        bubbleLegend.legendItem.group.element.classList
            .contains('highcharts-bubble-legend'),
        'Packed bubble legend item has highcharts-bubble-legend class.'
    );
    assert.strictEqual(
        chart.container.querySelectorAll('.highcharts-bubble-legend').length,
        1,
        'highcharts-bubble-legend class should appear on only one element.'
    );

    // Hiding a series rescales both packedbubble points and bubbleLegend.
    chart.series[0].hide();
    assert.deepEqual(
        chart.legend.bubbleLegend.ranges.map(r => r.value),
        [27, 18.5, 10],
        'Auto ranges update to remaining visible packedbubble series.'
    );
    assert.close(
        chart.legend.bubbleLegend.ranges[0].radius,
        chart.series[1].points[2].marker.radius,
        1,
        'Bubble legend radius matches remaining visible packedbubble max.'
    );

    // Packed bubble series with only null values should not produce NaN or
    // draw a broken key.
    chart.update({
        series: [{
            visible: true,
            data: [null, null]
        }, {
            data: []
        }]
    });
    assert.strictEqual(
        chart.container.querySelectorAll('.highcharts-legend-item').length,
        2,
        'No bubble legend item is rendered when packedbubble values are null.'
    );

    // Switching from empty auto-ranges to manual ranges should render the key.
    chart.legend.update({
        bubbleLegend: {
            ranges: [{ value: 10 }, { value: 50 }]
        }
    });
    assert.strictEqual(
        chart.legend.bubbleLegend.ranges.length,
        2,
        'Manual ranges apply cleanly after an empty auto-range render.'
    );
});
