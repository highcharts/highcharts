QUnit.test('Dot plot rendering, states and legend', assert => {
    const chart = Highcharts.chart('container', {
        chart: {
            // Redraws are immediate, so that updates can be asserted
            // right away, while the series still animates in
            animation: false,
            type: 'dotplot'
        },
        plotOptions: {
            series: {
                animation: { duration: 5000 }
            }
        },
        series: [{
            data: [20]
        }]
    });

    const series = chart.series[0],
        point = series.points[0],
        group = series.group,
        dotCount = () => series.points[0].graphic.element.childNodes.length,
        // The dots inherit their fill from the point group, so the
        // effective colour has to be read from the computed style rather
        // than from an attribute.
        dotFill = () => window.getComputedStyle(
            series.points[0].graphic.element.firstChild
        ).fill;

    assert.ok(
        !group.scaleY || group.scaleY === 1,
        'The series should not be scaled vertically while animating in, as ' +
        'that would squash the round symbols'
    );

    assert.strictEqual(
        group.element.getAttribute('opacity'),
        '0',
        'The series should fade in instead'
    );

    assert.strictEqual(dotCount(), 20, 'Twenty dots initially');

    series.setData([3]);
    assert.strictEqual(
        dotCount(),
        3,
        'Stale dots should be removed when the point value is lowered'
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

    const normal = dotFill();

    point.setState('hover');
    assert.notStrictEqual(
        dotFill(),
        normal,
        'Hovering a point should change the appearance of its dots'
    );

    point.setState('');
    assert.strictEqual(
        dotFill(),
        normal,
        'Leaving the hover state should restore the original appearance'
    );

    point.update({ color: '#ff0000' });
    assert.strictEqual(
        dotFill(),
        'rgb(255, 0, 0)',
        'Existing dots should be recoloured when the point colour updates'
    );

    assert.strictEqual(
        series.legendItem.symbol.symbolName,
        'circle',
        'The legend should show the round marker the series draws, not ' +
        'the rectangle inherited from the column series'
    );

    series.update({ marker: { symbol: 'rect' } });
    assert.strictEqual(
        series.legendItem.symbol.element.tagName,
        'rect',
        'The legend should follow marker.symbol, so an equalizer chart ' +
        'gets a rectangle'
    );
});
