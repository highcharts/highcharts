QUnit.test('Defaults', assert => {
    const chart = Highcharts.chart('container', {
        chart: {
            type: 'gauge'
        },
        title: {
            text: 'Highcharts gauge defauls'
        },
        series: [{
            data: [27]
        }]
    });

    assert.strictEqual(
        chart.yAxis[0].min,
        0,
        'When no axis extremes are given, min should be 0'
    );

    assert.ok(
        chart.yAxis[0].max > 27,
        'When no axis extremes are given, max should be greater than data (1pt)'
    );

    chart.series[0].setData([27, 42]);

    assert.ok(
        chart.yAxis[0].max > 42,
        'When no axis extremes are given, max should be greater than data (2pt)'
    );

    const axis = chart.yAxis[0];
    axis.update({
        min: 0,
        max: 100,
        tickPositions: [23, 40, 60, 78, 90]
    });

    assert.deepEqual(
        [axis.min, axis.max],
        [0, 100],
        'Explicit ticks should preserve the gauge extremes (#24971)'
    );

    axis.update({ max: null });

    assert.deepEqual(
        [axis.min, axis.max],
        [0, 90],
        'Only the automatic extreme should snap to a tick'
    );

    axis.update({ max: 100, startOnTick: true, endOnTick: true });

    assert.deepEqual(
        [axis.min, axis.max],
        [23, 90],
        'The gauge should still honor startOnTick and endOnTick'
    );
});
