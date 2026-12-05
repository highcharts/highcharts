QUnit.test('Gauge background(#3318)', function (assert) {
    $('#container').highcharts({
        chart: {
            type: 'gauge'
        },
        series: [
            {
                data: [10]
            }
        ]
    });
    $('#container').highcharts({
        id: 'LINE',
        chart: {
            polar: true,
            type: 'line'
        },
        series: [
            {
                data: [1, 1, 1, 1]
            }
        ]
    });

    assert.strictEqual(
        $('#container').highcharts().xAxis[0].plotBands.length,
        0,
        'No plot bands exist'
    );
});

QUnit.test('Gauge with empty pane background array (#25723)', function (assert) {
    const chart = Highcharts.chart('container', {
        chart: {
            type: 'gauge'
        },
        pane: {
            background: []
        },
        yAxis: {
            min: 0,
            max: 100
        },
        series: [{
            data: [10]
        }]
    });

    assert.ok(
        chart.yAxis[0].gridGroup.element.childNodes.length > 0,
        'The gauge should render grid lines when pane.background is an ' +
        'empty array (#25723)'
    );
});
