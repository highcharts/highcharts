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

    // Twenty-two dots in rows of four fill five rows and a half, so the
    // series above it has to continue in that half-filled row
    chart.update({
        plotOptions: {
            dotplot: {
                itemPadding: 0,
                marker: { symbol: 'circle' },
                slotsPerBar: 4
            },
            series: {
                stacking: 'normal'
            }
        }
    });
    series.setData([3]);
    chart.addSeries({ data: [22] });

    // The stacks are reversed by default, so the first series is on top
    const upper = chart.series[0].points[0],
        lower = chart.series[1].points[0],
        topRowY = Math.min(...lower.graphics.map(
            graphic => graphic.attr('y')
        )),
        topRow = lower.graphics.filter(
            graphic => Math.abs(graphic.attr('y') - topRowY) < 0.5
        );

    assert.strictEqual(
        Math.round(upper.graphics[0].attr('y')),
        Math.round(topRowY),
        'A stacked series should continue in the half-filled row of the ' +
        'series below it, not start a row above it'
    );

    assert.strictEqual(
        topRow.length,
        22 % 4,
        'The shared row should hold the dots left over by the series below'
    );

    assert.ok(
        upper.graphics[0].attr('x') >
            Math.max(...topRow.map(graphic => graphic.attr('x'))),
        'The first dot of the upper series should sit beside the dots it ' +
        'shares the row with, not on top of them'
    );

    assert.ok(
        4 * upper.graphics[0].attr('width') <=
            upper.shapeArgs.width + 0.5,
        'A full row of dots should fit the width of the column'
    );
});

QUnit.test('Dot plot grid', assert => {
    const chart = Highcharts.chart('container', {
        chart: {
            animation: false,
            height: 400,
            type: 'dotplot',
            width: 600
        },
        plotOptions: {
            series: {
                animation: false,
                stacking: 'normal'
            }
        },
        // The totals of the two series are far apart, so a slot count
        // based on one series alone doesn't fit the other
        series: [{
            data: [120, 90, 140, 110]
        }, {
            data: [2, 1, 3, 2]
        }]
    });

    const upper = chart.series[0].points[0],
        lower = chart.series[1].points[0];

    assert.strictEqual(
        Math.round(lower.graphics[0].attr('height') * 100),
        Math.round(upper.graphics[0].attr('height') * 100),
        'Stacked series should share one grid of dots, also when the ' +
        'number of slots per bar is found automatically'
    );

    // The slot count belongs to the column, so the second series can't
    // bring its own and break the grid the first one set up
    chart.series[0].update({ slotsPerBar: 3 }, false);
    chart.series[1].update({ slotsPerBar: 7 });

    assert.strictEqual(
        Math.round(chart.series[1].points[0].graphics[0].attr('height')),
        Math.round(chart.series[0].points[0].graphics[0].attr('height')),
        'The dots should keep one size when the series of a stack ask ' +
        'for a different number of slots'
    );
});
