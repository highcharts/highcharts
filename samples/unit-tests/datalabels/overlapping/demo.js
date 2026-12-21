QUnit.test('Overlapping dataLabels should be hidden', function (assert) {
    var chart = Highcharts.chart('container', {
            chart: {
                animation: false
            },
            plotOptions: {
                series: {
                    dataLabels: {
                        crop: false,
                        enabled: true,
                        rotation: 270
                    }
                }
            },
            series: [
                {
                    data: [
                        [0, 1],
                        [1, 1],
                        [2, 0]
                    ]
                },
                {
                    data: [
                        [0, 1],
                        [1, 2],
                        [2, 0.5]
                    ]
                }
            ]
        }),
        series = chart.series;

    assert.strictEqual(
        chart.series[0].points[0].dataLabel.opacity === 1 &&
            series[0].points[0].dataLabel.element.getAttribute('visibility') !==
                'hidden',
        true,
        'Rotated dataLabel visible (#7362).'
    );

    assert.strictEqual(
        chart.series[1].points[0].dataLabel.opacity === 0 ||
            series[1].points[0].dataLabel.element.getAttribute('visibility') ===
                'hidden',
        true,
        'Rotated dataLabel hidden (#7362).'
    );

    chart.update({
        plotOptions: {
            series: {
                dataLabels: {
                    allowOverlap: true
                }
            }
        }
    });

    assert.ok(
        chart.series[1].points[0].dataLabel.opacity === 1 &&
            series[1].points[0].dataLabel.element.getAttribute('visibility') !==
                'hidden',
        '#13449: dataLabel should be visible after updating allowOverlap'
    );

    chart.update({
        chart: {
            type: 'column'
        },
        plotOptions: {
            column: {
                grouping: false,
                dataLabels: {
                    useHTML: true,
                    allowOverlap: false,
                    rotation: 0
                }
            }
        },
        series: [{
            data: [2]
        }, {
            data: [1.999]
        }]
    });

    assert.strictEqual(
        (
            // Parallel HTML
            chart.series[1].points[0].dataLabel.div ||
            // Foreign object
            chart.series[1].points[0].dataLabel.element
        ).style['pointer-events'],
        'none',
        'Pointer events for overlapped labels should be disabled (#18821)'
    );
});

QUnit.test(
    'After zooming, dataLabels from hidden points should remain hidden.',
    function (assert) {
        var chart = Highcharts.chart('container', {
            chart: {
                type: 'heatmap',
                width: 200,
                height: 400,
                zoomType: 'xy'
            },
            colorAxis: {
                dataClasses: [
                    {
                        to: 100
                    },
                    {
                        from: 100,
                        to: 5000
                    }
                ]
            },
            series: [
                {
                    data: [
                        [0, 0, 67],
                        [0, 1, 2222],
                        [1, 0, 48],
                        [1, 1, 1117]
                    ],
                    dataLabels: {
                        enabled: true,
                        style: {
                            fontSize: '26px'
                        }
                    }
                }
            ]
        });

        Highcharts.fireEvent(
            chart.legend.allItems[1].legendItem.group.element,
            'click'
        );
        chart.xAxis[0].setExtremes(0.5);

        assert.ok(
            !chart.series[0].points[3].dataLabel ||
                chart.series[0].points[3].dataLabel.visibility === 'hidden',
            'The dataLabel should be hidden after zoom (#7815).'
        );
    }
);

QUnit.test(
    'Overlapping labels with paddings, applying width in styledMode (#20499)',
    function (assert) {
        var chart = Highcharts.chart('container', {
            chart: {
                type: 'bar',
                width: 530
            },
            yAxis: {
                min: -10,
                stackLabels: {
                    enabled: true
                }
            },
            plotOptions: {
                series: {
                    stacking: 'normal',
                    dataLabels: {
                        enabled: true
                    }
                }
            },
            series: [
                {
                    name: 'John',
                    data: [2.89765436543]
                },
                {
                    name: 'Jane',
                    data: [1.89765436543]
                },
                {
                    name: 'Joe',
                    data: [5.89765436543]
                }
            ]
        });

        assert.ok(
            chart.series[0].points[0].dataLabel.attr('y') < 0 ||
                chart.series[0].points[0].dataLabel.attr('opacity') === 0,
            'Overlapping dataLabel is hidden (#9119).'
        );

        chart.destroy();

        const markerWidth = 60;
        chart = Highcharts.chart('container', {
            chart: {
                styledMode: true
            },
            series: [{
                type: 'treegraph',
                keys: ['parent', 'id', 'level'],
                data: [
                    [undefined, 'Proto Indo-European'],
                    ['Proto Indo-European', 'Balto-Slavic'],
                    ['Proto Indo-European', 'Indo-Iraniasdsan']
                ],
                marker: {
                    symbol: 'rect',
                    height: '40px',
                    width: markerWidth
                },
                dataLabels: {
                    pointFormat: '{point.id}'
                }
            }]
        });

        assert.equal(
            chart.series[0].data[0].dataLabels[0].text.textWidth,
            markerWidth,
            'Defined width should be applied in styledMode (#20499).'
        );
    }
);

QUnit.test('Overlapping labels with responsive rotation (#23564)', assert => {
    const chart = Highcharts.chart('container', {
        chart: {
            width: 120,
            margin: 0
        },
        title: {
            text: ''
        },
        yAxis: {
            visible: false
        },
        xAxis: {
            categories: [
                'Apples',
                'Pears',
                'Oranges',
                'Bananas',
                'Avocados',
                'Grapes'
            ],
            visible: false
        },
        series: [{
            data: [3, 4, 3, 5, 4, 5],
            type: 'column',
            dataLabels: {
                enabled: true,
                format: '{point.category}',
                align: 'right',
                inside: true,
                padding: 0
            }
        }],
        responsive: {
            rules: [{
                condition: {
                    maxWidth: 500
                },
                chartOptions: {
                    series: [{
                        dataLabels: {
                            rotation: 90
                        }
                    }]
                }
            }]
        }
    });

    assert.ok(
        chart.series[0].points.every(
            point => point.dataLabel.opacity === 1
        ),
        'All dataLabels should be visible (#23564).'
    );
});

QUnit.test(
    'Labels hidden on first render show after an immediate zoom (#25784)',
    assert => {
        const clock = TestUtilities.lolexInstall();

        try {
            const chart = Highcharts.chart('container', {
                chart: {
                    animation: true,
                    type: 'scatter',
                    width: 400
                },
                xAxis: {
                    min: 0,
                    max: 100
                },
                series: [{
                    data: [[50, 1], [50.5, 1], [51, 1], [51.5, 1], [52, 1]],
                    dataLabels: {
                        enabled: true,
                        format: '{x}'
                    }
                }]
            });

            // Zoom in right after the chart is created, so the labels no
            // longer overlap while the initial hiding is still animating
            chart.xAxis[0].setExtremes(49, 53);

            TestUtilities.lolexRunAndUninstall(clock);

            assert.ok(
                chart.series[0].points.every(
                    point => point.dataLabel.opacity === 1
                ),
                'All dataLabels should be visible after zooming in right ' +
                'after the chart is created (#25784).'
            );
        } finally {
            TestUtilities.lolexUninstall(clock);
        }
    }
);
