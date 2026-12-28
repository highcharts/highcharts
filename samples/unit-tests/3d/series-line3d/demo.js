function pathCommands(series) {
    return series.graph.pathArray || series.graph.d;
}

QUnit.test('Hovering a rotated line3d', function (assert) {
    const chart = Highcharts.chart('container', {
            chart: {
                type: 'line3d',
                options3d: {
                    enabled: true,
                    alpha: 20,
                    beta: 70,
                    depth: 400,
                    viewDistance: 5
                }
            },
            xAxis: { min: 0, max: 10 },
            yAxis: { min: 0, max: 10 },
            zAxis: { min: 0, max: 10 },
            series: [{
                // Rotated, the flat x order of these points differs from the
                // order on screen
                data: [
                    [0, 1, 9], [2, 3, 1], [4, 2, 8], [6, 6, 0], [8, 4, 7],
                    [10, 8, 2], [1, 7, 5], [9, 1, 4]
                ]
            }]
        }),
        series = chart.series[0],
        controller = new TestController(chart);

    series.points.forEach(point => {
        assert.strictEqual(
            point.clientX,
            point.plotX,
            `clientX is the projected plotX (point ${point.index})`
        );
    });

    series.points.forEach(point => {
        controller.moveTo(
            chart.plotLeft + point.plotX,
            chart.plotTop + point.plotY
        );
        assert.strictEqual(
            chart.hoverPoint,
            point,
            `Hovering point ${point.index} on screen picks point ${point.index}`
        );
    });

    controller.moveTo(0, 0);
});

QUnit.test('spline3d and line3d defaults', function (assert) {
    const types = Highcharts.seriesTypes,
        line3dLineWidth = Highcharts.getOptions().plotOptions.line3d.lineWidth;

    assert.notStrictEqual(
        types.spline3d.defaultOptions,
        types.line3d.defaultOptions,
        'The two series types do not share one options object'
    );

    Highcharts.setOptions({ plotOptions: { spline3d: { lineWidth: 7 } } });

    assert.strictEqual(
        Highcharts.getOptions().plotOptions.line3d.lineWidth,
        line3dLineWidth,
        'Setting plotOptions.spline3d does not change plotOptions.line3d'
    );

    Highcharts.setOptions({
        plotOptions: { spline3d: { lineWidth: line3dLineWidth } }
    });
});

QUnit.test('spline3d curve', function (assert) {
    const chart = Highcharts.chart('container', {
        chart: {
            type: 'spline3d',
            options3d: {
                enabled: true,
                alpha: 0,
                beta: 0,
                depth: 100
            }
        },
        xAxis: { min: 0, max: 10 },
        yAxis: { min: 0, max: 10 },
        zAxis: { min: 0, max: 10 },
        series: [{
            // Turns back on itself horizontally
            data: [[0, 0, 5], [10, 5, 5], [0, 10, 5]]
        }]
    });

    let path = pathCommands(chart.series[0]);
    const [p0, p1] = chart.series[0].points,
        into = path[1], // The curve to the middle point
        out = path[2], // The curve away from it
        // Control points either side of the middle point
        ax = into[3] - p1.plotX,
        ay = into[4] - p1.plotY,
        bx = out[1] - p1.plotX,
        by = out[2] - p1.plotY;

    assert.deepEqual(
        path.map(seg => seg[0]),
        ['M', 'C', 'C'],
        'The path is one move and two curves'
    );
    assert.ok(
        Math.abs(ax * by - ay * bx) < 1e-6 && ax * bx + ay * by < 0,
        'Where the path turns back, the control points either side of the ' +
        'point are on one line through it, on opposite sides: no cusp'
    );
    assert.ok(
        p0.plotX < p1.plotX,
        'The test data really does reverse horizontally'
    );

    chart.series[0].update({
        connectNulls: true,
        data: [[0, 1, 5], [2, 4, 5], [4, null, 5], [6, 3, 5], [8, 6, 5]]
    });
    path = pathCommands(chart.series[0]);
    const visible = chart.series[0].points.filter(p => !p.isNull);

    assert.deepEqual(
        path.map(seg => seg[0]),
        ['M', 'C', 'C', 'C'],
        'With connectNulls, the curve runs past the null point without a gap'
    );
    assert.ok(
        path.every(seg => seg.slice(1).every(Number.isFinite)),
        'All path coordinates are numbers'
    );
    assert.deepEqual(
        path.map(seg => seg.slice(-2).map(Math.round)),
        visible.map(p => [p.plotX, p.plotY].map(Math.round)),
        'The curve passes through each non-null point'
    );

    chart.series[0].update({ connectNulls: false });
    path = pathCommands(chart.series[0]);
    assert.deepEqual(
        path.map(seg => seg[0]),
        ['M', 'C', 'M', 'C'],
        'Without connectNulls, the curve breaks at the null point'
    );
});

QUnit.test('line3d draws straight lines', function (assert) {
    const chart = Highcharts.chart('container', {
        chart: {
            type: 'line3d',
            options3d: { enabled: true, alpha: 15, beta: 30, depth: 100 }
        },
        zAxis: { min: 0, max: 10 },
        series: [{ data: [[0, 0, 1], [1, 3, 5], [2, 1, 9]] }]
    });

    assert.deepEqual(
        pathCommands(chart.series[0]).map(seg => seg[0]),
        ['M', 'L', 'L'],
        'The path is made of straight segments'
    );
});
