QUnit.test('Dot plot rendering, states and legend', assert => {
    const chart = Highcharts.chart('container', {
        chart: {
            // Redraws are immediate, so updates can be asserted
            // while the series still animates in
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
        // The dots inherit their fill from the point group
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

    // A null point destroys its graphic group, so stale entries in
    // point.graphics would point at a destroyed parent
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
        point.graphics[0].symbolName,
        'rect',
        'Existing dots should be redrawn when marker.symbol updates'
    );

    assert.strictEqual(
        series.legendItem.symbol.element.tagName,
        'rect',
        'The legend should follow marker.symbol, so an equalizer chart ' +
        'gets a rectangle'
    );

    series.update({ marker: { symbol: 'url(graphics/sun.png)' } });
    assert.strictEqual(
        series.legendItem.symbol?.element.tagName,
        'rect',
        'A symbol the legend cannot draw should keep the default ' +
        'rectangle instead of leaving the legend empty'
    );

    // Twenty-two dots in rows of four leave a half-filled row
    chart.update({
        plotOptions: {
            dotplot: {
                itemPadding: 0,
                marker: { symbol: 'circle' },
                slotsPerColumn: 4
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

QUnit.test('Dot plot on a reversed axis', assert => {
    const chart = Highcharts.chart('container', {
        chart: {
            animation: false,
            height: 400,
            type: 'dotplot',
            width: 600
        },
        plotOptions: {
            series: {
                animation: false
            }
        },
        yAxis: {
            max: 20,
            min: 0
        },
        series: [{
            data: [5]
        }]
    });

    const dots = () => chart.series[0].points[0].graphics,
        top = () => Math.min(...dots().map(graphic => graphic.attr('y'))),
        bottom = () => Math.max(...dots().map(
            graphic => graphic.attr('y') + graphic.attr('height')
        ));

    // The dots grow away from the threshold, so the far gap mirrors
    const gapBelow = chart.plotHeight - bottom();

    chart.yAxis[0].update({ reversed: true });

    assert.ok(
        top() >= 0 && bottom() <= chart.plotHeight,
        'The dots should stay inside the plot area on a reversed axis'
    );

    assert.strictEqual(
        Math.round(top() * 100),
        Math.round(gapBelow * 100),
        'A reversed axis should mirror the column, so the dots hang from ' +
        'the threshold instead of standing on it'
    );
});

QUnit.test('Dot plot in styled mode', assert => {
    const chart = Highcharts.chart('container', {
        chart: {
            animation: false,
            styledMode: true,
            type: 'dotplot'
        },
        plotOptions: {
            series: {
                animation: false
            }
        },
        series: [{
            data: [3]
        }, {
            data: [2]
        }]
    });

    const group = chart.series[1].points[0].graphic;

    assert.ok(
        group.element.getAttribute('class').indexOf('highcharts-point') > -1,
        'The point group should carry the point class the CSS hooks on'
    );

    assert.strictEqual(
        chart.series[1].points[0].graphics[0].element.hasAttribute('fill'),
        false,
        'The dots should leave the fill to CSS, so that they inherit the ' +
        'colour given to the point group'
    );

    assert.strictEqual(
        group.element.getAttribute('fill'),
        null,
        'The point group should not be given a fill outside styled mode ' +
        'either, since the colour comes from the color class'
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
        // The totals are far apart, so a count from one series alone
        // doesn't fit the other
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
        'number of slots per column is found automatically'
    );

    // The slot count belongs to the column, not to a series
    chart.series[0].update({ slotsPerColumn: 3 }, false);
    chart.series[1].update({ slotsPerColumn: 7 });

    assert.strictEqual(
        Math.round(chart.series[1].points[0].graphics[0].attr('height')),
        Math.round(chart.series[0].points[0].graphics[0].attr('height')),
        'The dots should keep one size when the series of a stack ask ' +
        'for a different number of slots'
    );

    // Narrow columns leave less width than one dot needs, and the cap
    // can't go below a single slot
    chart.series[1].remove(false);
    chart.series[0].update({
        data: new Array(20).fill(2),
        slotsPerColumn: 1
    }, false);
    chart.xAxis[0].update({
        categories: new Array(20).fill(0).map((value, index) => 'c' + index)
    });

    const dot = chart.series[0].points[0].graphics[0];

    assert.ok(
        dot.attr('width') <= chart.series[0].columnMetrics.paddedWidth,
        'A dot should never be wider than the space its column owns'
    );

    assert.strictEqual(
        Math.round(dot.attr('width')),
        Math.round(dot.attr('height')),
        'A dot that gives up its width should stay square'
    );
});
