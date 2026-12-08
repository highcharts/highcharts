QUnit.test('Legend object set to false (#5215)', function (assert) {
    // We only expect it to render without a JS error, that's all
    assert.expect(0);
    Highcharts.chart('container', {
        legend: false,

        series: [
            {
                data: [
                    29.9,
                    71.5,
                    106.4,
                    129.2,
                    144.0,
                    176.0,
                    135.6,
                    148.5,
                    216.4,
                    194.1,
                    95.6,
                    54.4
                ],
                type: 'column'
            }
        ]
    });
});

QUnit.test('Spacing and legend overflow (#6497)', function (assert) {
    var chart = Highcharts.chart('container', {
        chart: {
            type: 'pie',
            spacing: [10, 200, 15, 0]
        },

        series: [
            {
                showInLegend: true,
                data: [1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 4, 5, 6, 7]
            }
        ]
    });
    assert.ok(
        chart.legend.group.attr('translateX') > chart.spacing[3],
        'Legend is within spacing'
    );
});

QUnit.test('Hidden legend bogus SVG (#6769', function (assert) {
    var chart = Highcharts.chart('container', {
        credits: {
            enabled: false
        },
        title: {
            text: ''
        },
        yAxis: {
            visible: false
        },
        xAxis: {
            visible: false
        },
        series: [
            {
                data: [1],
                visible: false
            }
        ]
    });

    assert.strictEqual(
        chart.container.innerHTML.indexOf('stroke-width="#'),
        -1,
        'No bogus stroke-width found'
    );
});

QUnit.test('Legend resize', function (assert) {
    var clock = TestUtilities.lolexInstall();
    try {
        var chart = Highcharts.chart('container', {
                chart: {
                    width: 600,
                    animation: {
                        duration: 1
                    }
                },
                legend: {
                    borderWidth: 2
                },
                series: [
                    {
                        data: [1, 3, 2, 4]
                    }
                ]
            }),
            legendWidth = chart.legend.box.getBBox().width;

        chart.addSeries({
            data: [2, 4, 3, 5]
        });

        TestUtilities.lolexRunAndUninstall(clock);
        assert.notEqual(
            chart.legend.box.getBBox().width,
            legendWidth,
            'Legend width has changed (#7260)'
        );
    } finally {
        TestUtilities.lolexUninstall(clock);
    }
});

QUnit.test('Legend redraws', function (assert) {
    var visible = true,
        chart = Highcharts.chart('container', {
            legend: {
                labelFormatter: function () {
                    visible = this.visible;
                    return this.visible;
                }
            },
            series: [
                {
                    data: [1, 2, 3]
                }
            ]
        });

    chart.series[0].hide(true);

    assert.strictEqual(visible, false, 'Legend item text has changed (#2165)');

    chart.series[0].remove(false);

    chart.update({
        legend: {
            title: {
                text: 'Legend'
            }
        }
    });

    assert.strictEqual(
        chart.legend.group.attr('visibility'),
        'hidden',
        'Legend title should not be visible (#17167)'
    );
});

QUnit.test(
    'Legend item alignment after the font size update (#12705)',
    function (assert) {
        var chart = Highcharts.chart('container', {
                legend: {
                    borderWidth: 1,
                    verticalAlign: 'top'
                },
                series: [
                    {
                        data: [1, 2, 3]
                    }
                ]
            }),
            itemOriginalYPos = +chart.legend.allItems[0].legendItem.label
                .element.attributes.y.value;

        chart.update({
            legend: {
                itemStyle: {
                    fontSize: '24px'
                }
            }
        });

        assert.ok(
            itemOriginalYPos < +chart.legend.allItems[0].legendItem.label
                .element.attributes.y.value,
            'The item should be moved down.'
        );
    }
);

QUnit.test(
    'Legend symbol follows auto disabled markers (#24307)',
    function (assert) {
        const denseData = Array.from({ length: 200 }, (value, i) => i % 50);

        const symbolOpacity = series => series.legendItem.symbol.element
            .getAttribute('opacity');

        const chart = Highcharts.chart('container', {
            chart: {
                width: 600,
                animation: false
            },
            series: [
                {
                    data: denseData
                },
                {
                    data: denseData,
                    visible: false
                },
                {
                    data: [[0, 1], [50, 2], [100, 3], [150, 4], [199, 5]],
                    visible: false
                },
                {
                    type: 'scatter',
                    data: []
                },
                {
                    data: []
                }
            ]
        });

        assert.strictEqual(
            symbolOpacity(chart.series[0]),
            '0',
            'Markers hidden by enabledThreshold should be hidden in the ' +
                'legend too'
        );

        assert.strictEqual(
            symbolOpacity(chart.series[1]),
            '0',
            'A series hidden from the start should not show a legend marker'
        );

        assert.strictEqual(
            symbolOpacity(chart.series[2]),
            '1',
            'A hidden series should keep the marker it would show once ' +
                'visible'
        );

        assert.notStrictEqual(
            symbolOpacity(chart.series[3]),
            '0',
            'A series without points should keep its legend marker'
        );

        assert.notStrictEqual(
            symbolOpacity(chart.series[4]),
            '0',
            'An empty line series should keep its legend marker too'
        );

        chart.series[3].setData([[0, 1], [1, 2]]);

        assert.notStrictEqual(
            symbolOpacity(chart.series[3]),
            '0',
            'Adding points should not take the legend marker away'
        );

        chart.xAxis[0].setExtremes(0, 10);

        assert.strictEqual(
            symbolOpacity(chart.series[0]),
            '1',
            'Zooming in until the markers reappear should restore the ' +
                'legend marker'
        );

        chart.xAxis[0].setExtremes();

        // A single point marker should be reflected in the legend, even
        // though the series level markers are auto-disabled
        chart.series[0].points[10].update({
            marker: {
                enabled: true
            }
        });

        assert.strictEqual(
            symbolOpacity(chart.series[0]),
            '1',
            'An individual point marker should keep the legend marker'
        );

        chart.series[0].points[10].update({
            marker: {
                enabled: false
            }
        });

        assert.strictEqual(
            symbolOpacity(chart.series[0]),
            '0',
            'Turning the last point marker off should hide the legend marker'
        );

        chart.series[0].points[10].update({
            y: null,
            marker: {
                enabled: true
            }
        });

        assert.strictEqual(
            symbolOpacity(chart.series[0]),
            '0',
            'A marker on a null point should not show in the legend'
        );

        chart.series[0].update({
            type: 'column'
        });

        assert.notStrictEqual(
            symbolOpacity(chart.series[0]),
            '0',
            'The rectangle symbol of a column series should never be hidden'
        );
    }
);
