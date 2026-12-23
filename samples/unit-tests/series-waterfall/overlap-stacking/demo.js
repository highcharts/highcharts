QUnit.test('#12248 - Correct visible range for points.', function (assert) {
    var chart = Highcharts.chart('container', {
        chart: {
            type: 'waterfall'
        },
        yAxis: {
            stackLabels: {
                enabled: true
            }
        },
        plotOptions: {
            series: {
                stacking: 'overlap'
            }
        },
        series: [
            {
                stack: 'a',
                data: [-10],
                zIndex: 1
            },
            {
                stack: 'a',
                data: [30]
            },
            {
                stack: 'b',
                data: [-10],
                zIndex: 1
            },
            {
                stack: 'b',
                data: [20]
            }
        ]
    });

    var firstSeries = chart.series[0],
        yAxis = chart.yAxis[0],
        yMax = yAxis.max,
        stackState = [0, 30, 20];

    firstSeries.setVisible(false);
    firstSeries.setVisible(true);

    assert.strictEqual(
        yMax,
        yAxis.max,
        'The initial yAxis.max should be unchanged.'
    );

    assert.strictEqual(
        stackState.length,
        yAxis.waterfall.stacks[firstSeries.stackKey][0].stackState.length,
        'The number of the first stack\'s states should be unchanged.'
    );
});

QUnit.test(
    '#25742 - Overlap stacking with yAxis.reversedStacks: false',
    function (assert) {
        const chart = Highcharts.chart('container', {
                chart: {
                    type: 'waterfall'
                },
                yAxis: {
                    reversedStacks: false
                },
                plotOptions: {
                    series: {
                        stacking: 'overlap'
                    }
                },
                series: [{
                    data: [100]
                }, {
                    data: [-40]
                }]
            }),
            yAxis = chart.yAxis[0],
            getRange = point => [
                yAxis.toValue(point.shapeArgs.y, true),
                yAxis.toValue(point.shapeArgs.y + point.shapeArgs.height, true)
            ].map(Math.round);

        assert.deepEqual(
            getRange(chart.series[0].points[0]),
            [100, 0],
            'The first series should start from the threshold.'
        );

        assert.deepEqual(
            getRange(chart.series[1].points[0]),
            [100, 60],
            'The second series should start from the first one.'
        );

        yAxis.update({
            reversedStacks: true
        });

        assert.deepEqual(
            getRange(chart.series[1].points[0]),
            [0, -40],
            'With reversedStacks, the second series should start from the ' +
            'threshold.'
        );

        assert.deepEqual(
            getRange(chart.series[0].points[0]),
            [60, -40],
            'With reversedStacks, the first series should start from the ' +
            'second one.'
        );
    }
);
