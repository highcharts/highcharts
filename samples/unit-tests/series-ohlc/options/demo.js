QUnit.test('defaultOptions', function (assert) {
    // The type defaults are merged with inherited defaults in setOptions
    var ohlc = Highcharts.chart('container', {
        series: [{ type: 'ohlc' }]
    }).series[0].options;
    assert.strictEqual(
        ohlc.stickyTracking,
        true,
        'stickyTracking should default to true.'
    );
});

QUnit.test('Disabled options', function (assert) {
    var chart = Highcharts.stockChart('container', {
        series: [
            {
                type: 'ohlc'
            },
            {
                type: 'ohlc',
                stacking: true
            },
            {
                type: 'ohlc',
                stacking: 'percent'
            },
            {
                type: 'ohlc',
                stacking: 'normal'
            }
        ]
    });

    chart.series.forEach(series => {
        assert.ok(
            series.options.stacking === undefined,
            'Stacking should be disabled (#8817)'
        );
    });
});
