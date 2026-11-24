QUnit.test('Dot plot dynamics', assert => {
    const chart = Highcharts.chart('container', {
        chart: {
            type: 'dotplot',
            animation: false
        },
        plotOptions: {
            series: {
                animation: false
            }
        },
        series: [{
            data: [20]
        }]
    });

    const series = chart.series[0],
        dotCount = () => series.points[0].graphic.element.childNodes.length;

    assert.strictEqual(dotCount(), 20, 'Twenty dots initially');

    series.setData([3]);
    assert.strictEqual(
        dotCount(),
        3,
        'Stale dots should be removed when setData lowers the value'
    );

    series.points[0].update(1);
    assert.strictEqual(
        dotCount(),
        1,
        'Stale dots should be removed when point.update lowers the value'
    );

    // A null point destroys its graphic group, so stale entries left in
    // point.graphics would be re-used against a destroyed parent.
    series.setData([null]);
    assert.strictEqual(
        series.points[0].graphics.length,
        0,
        'Null point should leave no stale graphics behind'
    );

    series.setData([8]);
    assert.strictEqual(
        dotCount(),
        8,
        'All dots should be drawn again after the point was null'
    );
});
