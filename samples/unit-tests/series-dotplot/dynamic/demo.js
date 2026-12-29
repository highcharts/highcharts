QUnit.test('Dot plot rendering, states and legend', assert => {
    const chart = Highcharts.chart('container', {
        chart: {
            // Redraws are immediate, so updates can be asserted while the
            // series still animates in
            animation: false,
            height: 400,
            type: 'dotplot',
            width: 600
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
        dotFill = () => window.getComputedStyle(
            series.points[0].graphic.element.firstChild
        ).fill;

    assert.ok(
        !group.scaleY || group.scaleY === 1,
        'The series should not be scaled vertically while animating in, as ' +
        'that would squash the round symbols'
    );

    assert.ok(
        Number(group.element.getAttribute('opacity')) < 1,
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

    assert.strictEqual(
        series.legendItem.symbol.element.getAttribute('rx'),
        '0',
        'The legend should keep the corners of a square symbol, which it ' +
        'otherwise rounds into a pill'
    );

    series.update({ marker: { symbol: 'square' } });
    assert.strictEqual(
        series.legendItem.symbol.element.getAttribute('d').indexOf('A'),
        -1,
        'A square legend symbol should be drawn without arcs, for the ' +
        'same reason'
    );

    series.update({ marker: { symbol: 'url(graphics/sun.png)' } });
    assert.strictEqual(
        series.legendItem.symbol?.element.tagName,
        'rect',
        'A symbol the legend cannot draw should keep the default ' +
        'rectangle instead of leaving the legend empty'
    );

    // A symbol set on the series itself wins over plotOptions, so it has
    // to be cleared where it was set
    series.update({ marker: { symbol: 'circle' } }, false);

    // Twenty-two dots in rows of four leave a half-filled row
    chart.update({
        plotOptions: {
            dotplot: {
                itemPadding: 0,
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
        upper.graphics[0].element.tagName,
        'path',
        'Clearing marker.symbol should bring the dots back from an image ' +
        'to a drawn symbol'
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

QUnit.test('Dot plot stack with a hidden series', assert => {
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
                slotsPerColumn: 1,
                stacking: 'normal'
            }
        },
        yAxis: {
            max: 12,
            min: 0
        },
        series: [{ data: [2] }, { data: [3] }, { data: [4] }]
    });

    const top = () => Math.min(...chart.series[0].points[0].graphics.map(
            graphic => graphic.attr('y')
        )),
        stacked = top();

    chart.series[2].setVisible(false);

    assert.strictEqual(
        Math.round(top() - stacked),
        Math.round(4 * chart.yAxis[0].transA),
        'Hiding a series of a stack should let the series above it drop ' +
        'by the four dots it was holding, not leave them hanging'
    );

    chart.series[2].remove();

    assert.strictEqual(
        Math.round(top() - stacked),
        Math.round(4 * chart.yAxis[0].transA),
        'Removing that series should leave the column in the same place ' +
        'as hiding it'
    );
});

QUnit.test('Dot plot with an image symbol', assert => {
    // A transparent pixel, so that the test makes no request
    const image = 'url(data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///' +
        'yH5BAEAAAAALAAAAAABAAEAAAIBRAA7)';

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
        series: [{
            data: [6],
            marker: { symbol: image }
        }]
    });

    const point = chart.series[0].points[0],
        elements = point.graphics.map(graphic => graphic.element);

    assert.strictEqual(
        elements[0].tagName,
        'image',
        'An image symbol should be drawn as an image'
    );

    chart.setSize(620, 400, false);

    assert.deepEqual(
        point.graphics.map(graphic => graphic.element),
        elements,
        'Dots drawn from an image symbol should survive a redraw, since ' +
        'the renderer leaves them without a symbol name'
    );

    chart.series[0].update({ marker: { symbol: 'square' } });

    assert.strictEqual(
        chart.series[0].points[0].graphics[0].element.tagName,
        'path',
        'Updating away from an image symbol should still replace the dots'
    );
});

QUnit.test('Dot plot on an inverted chart', assert => {
    const chart = Highcharts.chart('container', {
        chart: {
            animation: false,
            height: 400,
            inverted: true,
            type: 'dotplot',
            width: 600
        },
        plotOptions: {
            series: {
                animation: false,
                stacking: 'normal'
            }
        },
        yAxis: {
            max: 14,
            min: 0
        },
        series: [{ data: [3] }, { data: [4] }]
    });

    // The series group carries the inverting transform, so the dots are
    // measured on screen rather than in the coordinates they are drawn in
    const boxes = series => series.points[0].graphics.map(
            graphic => graphic.element.getBoundingClientRect()
        ),
        first = boxes(chart.series[0]),
        second = boxes(chart.series[1]);

    assert.strictEqual(
        first.length,
        3,
        'An inverted chart should draw one dot per unit, as an upright ' +
        'one does'
    );

    assert.strictEqual(
        new Set(first.map(box => Math.round(box.top))).size,
        1,
        'The dots of a point should line up along the horizontal value axis'
    );

    assert.ok(
        Math.min(...first.map(box => box.left)) >
            Math.max(...second.map(box => box.left)) ||
        Math.min(...second.map(box => box.left)) >
            Math.max(...first.map(box => box.left)),
        'The stacked series should follow each other along the value ' +
        'axis, not overlap'
    );
});

QUnit.test('Dot plot in styled mode', assert => {
    const chart = Highcharts.chart('container', {
        chart: {
            animation: false,
            height: 400,
            styledMode: true,
            type: 'dotplot',
            width: 600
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

    const point = chart.series[1].points[0],
        className = point.graphic.element.getAttribute('class');

    assert.ok(
        className.indexOf('highcharts-point') > -1,
        'The point group should carry the point class the CSS hooks on'
    );

    assert.ok(
        className.indexOf('highcharts-color-1') > -1,
        'The point group should carry the color class, which is what the ' +
        'styled mode sample paints the dots with'
    );

    assert.strictEqual(
        point.graphics[0].element.hasAttribute('fill'),
        false,
        'The dots should leave the fill to CSS, so that they inherit the ' +
        'colour given to the point group'
    );

    assert.strictEqual(
        point.graphic.element.getAttribute('fill'),
        null,
        'The point group should not be given a fill in styled mode, since ' +
        'the colour comes from the color class'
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
        series: [{
            data: [120, 90, 140, 110]
        }, {
            data: [2, 1, 3, 2]
        }]
    });

    chart.series[0].update({ slotsPerColumn: 3 }, false);
    chart.series[1].update({ slotsPerColumn: 7 });

    assert.strictEqual(
        Math.round(chart.series[1].points[0].graphics[0].attr('height')),
        Math.round(chart.series[0].points[0].graphics[0].attr('height')),
        'The dots should keep one size when the series of a stack ask ' +
        'for a different number of slots'
    );

    // Twenty categories leave a column less width than one dot needs, and
    // the slot count cannot go below one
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
});

QUnit.test('Dot plot stacks', assert => {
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
                itemPadding: 0,
                slotsPerColumn: 1,
                stacking: 'normal',
                threshold: 5
            }
        },
        // The second axis shares the plot area with the first one, since
        // the stack key tells the x axes apart but not the y ones
        yAxis: [{
            max: 20,
            min: -5
        }, {
            max: 20,
            min: -5
        }],
        series: [{ data: [6] }, { data: [3] }, {
            data: [4],
            slotsPerColumn: 4,
            threshold: 0,
            yAxis: 1
        }]
    });

    const yAxis = chart.yAxis[0],
        dots = index => chart.series[index].points[0].graphics,
        top = index => Math.min(...dots(index).map(
            graphic => graphic.attr('y')
        )),
        bottom = index => Math.max(...dots(index).map(
            graphic => graphic.attr('y') + graphic.attr('height')
        )),
        rows = index => new Set(dots(index).map(
            graphic => Math.round(graphic.attr('y'))
        )).size;

    // The stacks are reversed by default, so the second series is at the
    // bottom of the stack, and its value is under the threshold
    assert.strictEqual(
        Math.round(bottom(1)),
        Math.round(yAxis.toPixels(5, true)),
        'A stack should start where the columns of the series start, ' +
        'which is the threshold'
    );

    assert.strictEqual(
        Math.round(top(1)),
        Math.round(yAxis.toPixels(8, true)),
        'Its dots should run up from there, since the axis splits a ' +
        'stack that starts at the threshold by the sign of the value'
    );

    assert.strictEqual(
        Math.round(bottom(0)),
        Math.round(top(1)),
        'The series above should sit on the dots below it'
    );

    assert.strictEqual(
        Math.round(top(0)),
        Math.round(yAxis.toPixels(14, true)),
        'And carry the value of its own point from there'
    );

    assert.strictEqual(
        rows(2),
        1,
        'A series on another y axis should keep its own slotsPerColumn, ' +
        'not take it from the series it shares a stack key with'
    );
});
