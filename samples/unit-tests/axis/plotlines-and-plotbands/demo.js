QUnit.test('Missing plotband when range is small (#4964)', function (assert) {
    var chart = Highcharts.chart('container', {
        xAxis: {
            min: 1452666442250,
            max: 1453899392750,
            type: 'datetime',
            plotBands: [
                {
                    color: '#BDBDBD',
                    from: 1453101708000,
                    id: 'plotband-1',
                    to: 1453109508000
                },
                {
                    color: 'red',
                    from: 1453726531000,
                    to: 1453728606000
                }
            ]
        },
        series: [{}]
    });

    assert.strictEqual(
        chart.xAxis[0].plotBands[1].svgElem.d.split(' ')[1] !==
            chart.xAxis[0].plotBands[1].svgElem.d.split(' ')[6],
        true,
        'Second plotband is visible'
    );

    // #15639
    chart.xAxis[0].destroy();
    chart.xAxis[0].removePlotBand('plotband-1');

});

QUnit.test(
    'Plot bands on added axis should be exported (#5082)',
    function (assert) {
        var chart = Highcharts.chart('container', {
            chart: {
                height: 300
            },

            xAxis: {
                categories: [
                    'Jan',
                    'Feb',
                    'Mar',
                    'Apr',
                    'May',
                    'Jun',
                    'Jul',
                    'Aug',
                    'Sep',
                    'Oct',
                    'Nov',
                    'Dec'
                ]
            },

            yAxis: {
                title: {
                    text: 'Temperature'
                },
                lineWidth: 2,
                lineColor: '#F33',
                id: 'temperature-axis'
            },

            series: [
                {
                    name: 'Temperature',
                    data: [
                        7.0,
                        6.9,
                        9.5,
                        14.5,
                        18.2,
                        21.5,
                        25.2,
                        26.5,
                        23.3,
                        18.3,
                        13.9,
                        9.6
                    ],
                    color: '#F33'
                }
            ]
        });

        assert.strictEqual(chart.yAxis.length, 1, 'Chart has one Y axis');

        // Add secondary yAxis
        chart.addAxis({
            id: 'rainfall-axis',
            title: {
                text: 'Rainfall'
            },
            lineWidth: 2,
            lineColor: '#08F',
            opposite: true
        });

        // Add a plot band to it
        chart.yAxis[1].addPlotBand({
            color: '#abcdef',
            from: 12,
            to: 25
        });

        // ... and a series
        chart.addSeries({
            name: 'Rainfall',
            type: 'column',
            color: '#08F',
            yAxis: 'rainfall-axis',
            data: [
                49.9,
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
            ]
        });

        // Export it
        $('#output').html(chart.exporting.getSVG());

        assert.strictEqual(
            $('#output path[fill="#abcdef"]').length,
            1,
            'Correctly filled path is present in the export'
        );
    }
);

QUnit.test('Defaults', assert => {
    const chart = Highcharts.chart('container', {
        title: {
            text: 'Sensible defaults'
        },

        xAxis: {
            categories: [
                'Jan',
                'Feb',
                'Mar',
                'Apr',
                'May',
                'Jun',
                'Jul',
                'Aug',
                'Sep',
                'Oct',
                'Nov',
                'Dec'
            ],

            plotLines: [
                {
                    value: 5.5
                }
            ]
        },

        yAxis: {
            plotBands: [
                {
                    from: 100,
                    to: 120
                }
            ]
        },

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
                ]
            }
        ]
    });

    assert.strictEqual(
        chart.xAxis[0].plotLines[0].svgElem.element.getAttribute(
            'stroke-width'
        ),
        '1',
        'A default stroke width should be applied to the plot line'
    );

    const colorRegex = /^(#[0-9a-f]{6}|var\(--highcharts-[a-z0-9\-]+\))$/;
    assert.ok(
        colorRegex.test(
            chart.xAxis[0].plotLines[0].svgElem.element.getAttribute(
                'stroke'
            )
        ),
        'A default stroke color should be applied to the plot line'
    );

    assert.ok(
        colorRegex.test(
            chart.yAxis[0].plotBands[0].svgElem.element.getAttribute(
                'fill'
            )
        ),
        'A default fill color should be applied to the plot band'
    );
});

QUnit.test('General tests', function (assert) {
    var chart = Highcharts.chart('container', {
        chart: {
            width: 600,
            marginRight: 50
        },
        xAxis: {
            type: 'datetime',
            plotBands: [
                {
                    color: '#FCFFC5',
                    from: '2024-02-01',
                    to: '2024-04-01',
                    zIndex: 10,
                    borderWidth: 3,
                    borderColor: 'black'
                }
            ],
            plotLines: [
                {
                    color: 'red',
                    value: '2024-05-01',
                    width: 3
                }
            ]
        },

        yAxis: {
            plotLines: [
                {
                    value: 12500,
                    className: 'my-custom-class',
                    width: 2,
                    color: 'red',
                    label: {
                        align: 'right',
                        textAlign: 'left',
                        text: 'label'
                    }
                }, {
                    value: 15000,
                    color: 'red',
                    label: {
                        align: 'right',
                        clip: true,
                        textAlign: 'left',
                        text: 'label'
                    }
                }, {
                    value: 12000,
                    color: 'red',
                    label: {
                        clip: true,
                        // eslint-disable-next-line max-len
                        text: 'Lorem ipsum dolor sit amet, consetetur sadipscing elitr, sed diam nonumy eirmod tempor invidunt ut labore et dolore magna aliquyam erat, sed diam voluptua. At vero eos et accusam et justo duo dolores et ea rebum. Stet clita kasd gubergren, no sea takimata sanctus est Lorem ipsum dolor sit amet. Lorem ipsum dolor sit amet, consetetur sadipscing elitr, sed diam nonumy eirmod tempor invidunt ut labore et dolore magna aliquyam erat, sed diam voluptua. At vero eos et accusam et justo duo dolores et ea rebum. Stet clita kasd gubergren, no sea takimata sanctus est Lorem ipsum dolor sit amet. '
                    }
                }
            ]
        },
        series: [
            {
                data: [
                    2900.9,
                    701.5,
                    10006.4,
                    12009.2,
                    1404.0,
                    1076.0,
                    135.6,
                    148.5,
                    21006.4
                ],
                pointStart: '2024-01-01',
                pointIntervalUnit: 'month'
            }
        ]
    });

    assert.ok(
        chart.yAxis[0].plotLines[0].svgElem.element
            .classList
            .contains('my-custom-class'),
        'Class name should be applied to plot lines (#8415, #20586)'
    );

    var plPath = chart.xAxis[0].plotLines[0].svgElem.d.split(' '),
        pbPath = chart.xAxis[0].plotBands[0].svgElem.d.split(' ');

    assert.strictEqual(
        pbPath[pbPath.length - 1],
        'Z',
        'A border should be rendered around the shape (#5909)'
    );

    assert.close(
        plPath[1],
        chart.xAxis[0].toPixels(Date.UTC(2024, 4, 1)),
        1,
        'Datetime input for plot line should be converted to pixels'
    );

    assert.close(
        pbPath[1],
        chart.xAxis[0].toPixels(Date.UTC(2024, 1, 1)),
        1,
        'Datetime input for plot band should be converted to pixels'
    );

    assert.ok(
        chart.yAxis[0].plotLines[0].label.actualWidth > 0,
        'Plot line label should be able to render outside plot area #17888.'
    );

    assert.strictEqual(
        chart.yAxis[0].plotLines[1].label.actualWidth,
        0,
        `Plot label with clip: true should not be able to render outside plot
        area #15777.`
    );

    var longLabelPlotLine = chart.yAxis[0].plotLines[2],
        longLabel = longLabelPlotLine.label,
        labelRight = longLabel.alignAttr.x + longLabel.getBBox().width,
        plotRight = chart.plotLeft + chart.plotWidth;

    assert.ok(
        labelRight <= plotRight,
        'Plot line label with clip: true should not extend beyond plot area ' +
        'right edge #22758.'
    );

    // Radial Axes plot lines
    var plotLineValue = 27,
        axis,
        plotLine,
        bBox,
        center,
        end,
        start,
        plotLineLength;

    chart = Highcharts.chart('container', {
        chart: {
            type: 'solidgauge'
        },
        title: null,
        pane: {
            center: ['50%', '50%'],
            size: '100%',
            startAngle: -90,
            endAngle: 90,
            background: {
                innerRadius: '43%',
                outerRadius: '100%',
                shape: 'arc'
            },
            innerSize: '43%'
        },
        yAxis: {
            min: 0,
            max: 200,
            lineWidth: 0,
            minorTickInterval: null,
            plotLines: [
                {
                    color: '#268FDD',
                    width: 2,
                    value: plotLineValue,
                    zIndex: 5
                }
            ]
        },
        series: [
            {
                innerRadius: '43%',
                data: [80]
            }
        ]
    });

    axis = chart.yAxis[0];
    plotLine = axis.plotLines[0];
    bBox = plotLine.svgElem.getBBox();
    center = chart.pane[0].center;
    end = axis.getPosition(plotLineValue);
    start = {
        x: center[0] + chart.plotLeft,
        y: center[1] + chart.plotTop
    };
    plotLineLength = Math.sqrt(
        Math.pow(bBox.width, 2) + Math.pow(bBox.height, 2)
    );

    assert.equal(
        (
            0.57 *
            Math.sqrt(
                Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2)
            )
        ).toFixed(3),
        plotLineLength.toFixed(3),
        'RadialAxis plotLine should be plotted ' +
            'from inner to outer radius (percentage radius).'
    );

    /*
    Commented out test when implementing pane.innerSize. It was already faulty,
    as the plot band size didn't update (only the plot line).
    const innerRadiusPx = 50;
    chart.update({
        pane: {
            background: {
                innerRadius: innerRadiusPx
            }
        }
    });

    plotLine = chart.yAxis[0].plotLines[0];
    bBox = plotLine.svgElem.getBBox();
    plotLineLength = Math.sqrt(
        Math.pow(bBox.width, 2) + Math.pow(bBox.height, 2)
    );

    assert.equal(
        (
            Math.sqrt(
                Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2)
            ) - innerRadiusPx
        ).toFixed(3),
        plotLineLength.toFixed(3),
        'RadialAxis plotLine should be plotted from ' +
            'inner to outer radius (pixel radius).'
    );
    */
});

QUnit.test(
    '#6433 - axis.update leaves empty plotbands\' groups',
    function (assert) {
        var chart = new Highcharts.Chart('container', {
            chart: {
                width: 600
            },
            xAxis: {
                plotBands: [
                    {
                        from: 0.5,
                        to: 1,
                        color: 'red'
                    }
                ]
            },
            series: [
                {
                    data: [10, 20]
                }
            ]
        });

        chart.xAxis[0].update({});
        chart.xAxis[0].update({});

        assert.strictEqual(
            chart.container.getElementsByClassName('highcharts-plot-bands-0')
                .length,
            1,
            'Just one plotband group'
        );
    }
);

QUnit.test('#7709 - From and to infinity', function (assert) {
    var chart = Highcharts.chart('container', {
        xAxis: {
            plotBands: [
                {
                    color: '#FCFFC5',
                    from: -Infinity,
                    to: Date.UTC(2010, 0, 3)
                },
                {
                    color: '#FCFFC5',
                    from: Date.UTC(2010, 0, 7),
                    to: Infinity
                }
            ],
            tickInterval: 24 * 3600 * 1000, // one day
            type: 'datetime'
        },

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
                    216.4
                ],
                pointStart: Date.UTC(2010, 0, 1),
                pointInterval: 24 * 3600 * 1000
            }
        ]
    });

    assert.strictEqual(
        chart.container.querySelectorAll('.highcharts-plot-band').length,
        2,
        'Two plot bands should be created'
    );
});

QUnit.test('#6521 - missing labels for narrow bands', function (assert) {
    var chart = Highcharts.chart('container', {
        chart: {
            animation: false,
            width: 600
        },
        xAxis: {
            showEmpty: true,
            min: Date.UTC(2016, 0, 13),
            max: Date.UTC(2016, 0, 27),
            type: 'datetime',
            plotBands: [
                {
                    color: '#BDBDBD',
                    from: Date.UTC(2016, 0, 18, 4),
                    to: Date.UTC(2016, 0, 18, 4, 20),
                    label: {
                        rotation: 90,
                        text: 'Wide Enough',
                        inside: false
                    }
                },
                {
                    color: 'red',
                    from: Date.UTC(2016, 0, 25, 8),
                    to: Date.UTC(2016, 0, 25, 8),
                    label: {
                        rotation: 90,
                        text: 'Too Narrow',
                        inside: false
                    }
                }
            ]
        },
        series: [{}]
    });

    assert.strictEqual(
        chart.xAxis[0].plotBands[0].label.element.textContent,
        'Wide Enough',
        'First label set'
    );
    assert.strictEqual(
        chart.xAxis[0].plotBands[1].label.element.textContent,
        'Too Narrow',
        'Second label set'
    );

    chart.xAxis[0].setExtremes(null, Date.UTC(2016, 0, 20));
    assert.strictEqual(
        chart.xAxis[0].plotBands[1].label.attr('visibility'),
        'hidden',
        'Outside range, label hidden'
    );

    chart.xAxis[0].setExtremes(null, Date.UTC(2016, 0, 30));
    assert.notEqual(
        chart.xAxis[0].plotBands[1].label.attr('visibility'),
        'hidden',
        'Inside range, label shown'
    );
});

// Highcharts 4.0.4, Issue #2361
// X axis plot bands disappear when zooming in
QUnit.test('Plotbands clip (#2361)', function (assert) {
    var chart = Highcharts.chart('container', {
        xAxis: {
            minRange: 1,
            plotBands: [
                {
                    color: '#FCFFC5',
                    from: 1,
                    to: 3,
                    label: {
                        text:
                            'I will dissapear if you zoom in <br/>so ' +
                            'the start of the band isn\'t visible'
                    }
                }
            ]
        },
        yAxis: {
            gridLineWidth: 0
        },

        series: [
            {
                type: 'column',
                data: [1, 2, 3, 4, 5, 6],
                pointPlacement: 'between'
            }
        ]
    });
    assert.notEqual(
        chart.xAxis[0].plotBands[0].label,
        null,
        'Plotbands should be visible after zooming '
    );
    $('#container').highcharts().xAxis[0].setExtremes(2, 5);

    assert.notEqual(
        chart.xAxis[0].plotBands[0].label,
        null,
        'Plotbands should be visible after zooming'
    );
    $('#container').highcharts().xAxis[0].setExtremes(4, 5);
    assert.equal(
        chart.xAxis[0].plotBands[0].label.visibility,
        'hidden',
        'Plotbands should be hidden after zooming'
    );
});

QUnit.test(
    '#8356: support for plot lines & bands labels formatter.',
    function (assert) {
        var plotLine,
            plotBand,
            formatterCallback = function () {
                return 'Label is visible.';
            },
            chart = Highcharts.chart('container', {
                xAxis: {
                    plotLines: [
                        {
                            value: 1,
                            color: '#f00',
                            width: 1,
                            label: {
                                formatter: formatterCallback
                            }
                        }
                    ],
                    plotBands: [
                        {
                            from: 2,
                            to: 5,
                            color: 'rgba(255, 255, 0, 0.2)',
                            width: 1,
                            label: {
                                formatter: formatterCallback
                            }
                        }
                    ]
                },
                series: [
                    {
                        data: [1, 2, 6, 1, 2, 4, 9]
                    }
                ]
            });

        plotLine = chart.xAxis[0].plotLines[0];
        plotBand = chart.xAxis[0].plotBands[0];

        assert.ok(
            plotLine.label &&
                plotLine.label.element.textContent.indexOf(
                    formatterCallback()
                ) > -1,
            'Plot line label is visible.'
        );

        assert.ok(
            plotBand.label &&
                plotBand.label.element.textContent.indexOf(
                    formatterCallback()
                ) > -1,
            'Plot band label is visible.'
        );

        chart.update({
            xAxis: {
                plotLines: [
                    {
                        value: 1,
                        color: '#f00',
                        width: 1,
                        label: {
                            formatter: ctx => (
                                (ctx && '###') || ''
                            )
                        }
                    }
                ],
                plotBands: [
                    {
                        from: 2,
                        to: 5,
                        color: 'rgba(255, 255, 0, 0.2)',
                        width: 1,
                        label: {
                            formatter: ctx => (
                                (ctx && '###') || ''
                            )
                        }
                    }
                ]
            }
        });

        plotLine = chart.xAxis[0].plotLines[0];
        plotBand = chart.xAxis[0].plotBands[0];

        assert.strictEqual(
            '###',
            plotLine.label.element.textContent,
            'ES6 arrow function formatter works for plot line.'
        );

        assert.strictEqual(
            '###',
            plotBand.label.element.textContent,
            'ES6 arrow function formatter works for plot band.'
        );
    }
);

QUnit.test(
    '#13375: Click event on dynamically added plotBands.',
    function (assert) {
        let plotBandClicked;

        const chart = Highcharts.chart('container', {
                series: []
            }),
            { plotLeft, plotTop } = chart,
            top = plotTop - 20,
            left = plotLeft - 20;

        chart.xAxis[0].addPlotBand({
            from: 0,
            to: 3,
            id: 'plotband',
            events: {
                click: function () {
                    plotBandClicked = true;
                }
            }
        });

        chart.addSeries({
            data: [1, 2, 3, 4, 5, 6]
        });

        const controller = new TestController(chart);

        let { plotX, plotY } = chart.series[0].data[2];

        controller.triggerEvent(
            'mouseover',
            plotX + left,
            plotY + top,
            {},
            false
        );
        controller.click(
            plotX + left,
            plotY + top,
            {},
            false
        );

        assert.ok(
            plotBandClicked,
            'Plot band click event was correctly triggered.'
        );

        let es6CallbackCalled = false;

        chart.xAxis[0].addPlotBand({
            from: 3,
            to: 6,
            id: 'plotband',
            events: {
                click: (e, ctx) => {
                    es6CallbackCalled = (
                        e && ctx && true
                    ) || false;
                }
            }
        });

        ({ plotX, plotY } = chart.series[0].data[5]);

        controller.triggerEvent(
            'mouseover',
            plotX + left,
            plotY + top,
            {},
            false
        );
        controller.click(
            plotX + left,
            plotY + top,
            {},
            false
        );

        assert.ok(
            es6CallbackCalled,
            'Es6 arrow function callback was correctly triggered.'
        );
    }
);

QUnit.test('Dynamically added plotbands', function (assert) {
    const chart = Highcharts.chart('container', {
        chart: {
            zoomType: 'xy'
        },
        xAxis: {
            tickInterval: 24 * 3600 * 1000,
            type: 'datetime',
            visible: false
        },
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
                    100,
                    110,
                    120,
                    101,
                    115,
                    128,
                    99,
                    80,
                    132
                ],
                pointStart: Date.UTC(2010, 0, 1),
                pointInterval: 24 * 3600 * 1000
            }
        ]
    });

    chart.xAxis[0].addPlotBand({
        color: '#FCFFC5',
        from: Date.UTC(2010, 0, 2),
        to: Date.UTC(2010, 0, 4)
    });

    assert.ok(
        !chart.xAxis[0].plotBands[0].svgElem,
        '#14310: plotBand should not render when axis is not visible'
    );

    chart.update({
        xAxis: {
            visible: true
        }
    });

    assert.ok(
        !!chart.xAxis[0].plotBands[0].svgElem,
        '#14310: plotBand should render when axis visibility gets ' +
        'dynamically updated'
    );

    chart.xAxis[0].update({}, false);
    chart.xAxis[0].addPlotBand({
        color: '#FCFFC5',
        from: Date.UTC(2010, 0, 4),
        to: Date.UTC(2010, 0, 5)
    });
    chart.redraw();

    assert.strictEqual(
        chart.xAxis[0].plotBands.length,
        2,
        '#14053: plotBands from before update with redraw=false should also ' +
        'be added'
    );

    chart.series[0].hide();

    assert.ok(
        chart.xAxis[0].plotBands[0].svgElem.pathArray.isFlat,
        '#15434: plotBand should be hidden series is hidden'
    );
});

QUnit.test('#14254: plotBands.acrossPanes', function (assert) {
    var chart = Highcharts.stockChart('container', {
        series: [
            {
                data: [1, 2, 3, 4]
            },
            {
                data: [1, 2, 3, 4],
                yAxis: 1,
                xAxis: 1
            }
        ],
        yAxis: [
            {
                height: '50%',
                // Reaches below the pane (#6257)
                plotBands: [
                    {
                        from: -100,
                        to: 1
                    }
                ]
            },
            {
                height: '50%',
                top: '50%'
            }
        ],
        xAxis: [
            {
                plotBands: [
                    {
                        from: 2,
                        to: 3,
                        acrossPanes: false
                    },
                    {
                        from: 2,
                        to: 3,
                        acrossPanes: true
                    }
                ],
                height: '50%'
            },
            {
                top: '50%',
                height: '50%'
            }
        ]
    });

    var bands = [
        chart.xAxis[0].plotBands[0].svgElem.getBBox(),
        chart.xAxis[0].plotBands[1].svgElem.getBBox()
    ];

    assert.ok(
        bands[1].height > bands[0].height,
        'plotBand with acrossPanes = true has greater height'
    );

    assert.close(
        Number(chart.yAxis[0].plotBandClip.attr('height')),
        chart.yAxis[0].len,
        1,
        '#6257: a band should be clipped to its own pane, not to the whole ' +
            'plot area'
    );
});

QUnit.test(
    '#21521: Hiding overlapping plotBand/plotLine labels ',
    function (assert) {
        const chart = Highcharts.chart('container', {
                xAxis: {
                    plotBands: [{
                        from: 0,
                        to: 1,
                        label: {
                            text: '0000000000000000'
                        }
                    },
                    {
                        from: 0,
                        to: 1,
                        label: {
                            text: '================'
                        }
                    },
                    {
                        from: 0,
                        to: 1,
                        label: {
                            text: '%%%%%%%%%%%%%%%%'
                        }
                    }]
                },

                series: [{
                    data: [1, 2, 3]
                }]
            }),
            xAxis = chart.series[0].xAxis,
            opacityTester = vals => {
                const plotBands = xAxis.plotBands;

                for (let i = 0; i < 3; i++) {
                    assert.strictEqual(
                        plotBands[i].label.opacity,
                        vals[i],
                        `Opacity of label number ${i} should be ${vals[i]}`
                    );
                }
            };

        opacityTester([1, 0, 0]);

        chart.series[0].xAxis.update({
            plotBands: [{
                from: 0,
                to: 1,
                label: {
                    text: 'UpdatedLabelText',
                    allowOverlap: true
                }
            },
            {
                from: 0,
                to: 1,
                label: {
                    text: '================',
                    allowOverlap: true
                }
            },
            {
                from: 0,
                to: 1,
                label: {
                    text: '%%%%%%%%%%%%%%%%'
                }
            }]
        });

        opacityTester([1, 1, 1]);

        assert.strictEqual(
            chart.series[0].xAxis.plotBands[0].label.element.textContent,
            'UpdatedLabelText',
            'First label text should be correct after update'
        );
    }
);

QUnit.test('Rotated HTML plot line labels (#25767)', assert => {
    const plotLine = (value, useHTML, allowOverlap = false) => ({
            value,
            width: 1,
            label: { text: 'Event', rotation: 90, useHTML, allowOverlap }
        }),
        chart = Highcharts.chart('container', {
            chart: { animation: false, width: 600 },
            xAxis: {
                min: 0,
                max: 10,
                plotLines: [
                    plotLine(2, true),
                    plotLine(5, true),
                    plotLine(5, true),
                    plotLine(8, false)
                ]
            },
            series: [{ data: [[0, 1], [10, 2]] }]
        }),
        axis = chart.xAxis[0],
        opacities = () => axis.plotLines.map(line => line.label.opacity);

    assert.deepEqual(
        opacities(),
        [1, 1, 0, 1],
        'Only the overlapping HTML label is hidden'
    );

    axis.plotLines[2].update({ value: 6 });
    chart.redraw();
    assert.deepEqual(
        opacities(),
        [1, 1, 1, 1],
        'The previously hidden HTML label reappears after moving'
    );

    axis.addPlotLine(plotLine(5, true, true));
    chart.redraw();
    assert.deepEqual(
        opacities(),
        [1, 1, 1, 1, 1],
        'The label with allowOverlap stays visible'
    );

    axis.addPlotLine(plotLine(2, false));
    chart.redraw();
    assert.deepEqual(
        opacities(),
        [1, 1, 1, 1, 1, 0],
        'An overlapping SVG label is hidden behind an HTML label'
    );

    // Allow the alignment to animate, but use its destination for overlap.
    chart.update({ chart: { animation: { duration: 100 } } });
    axis.plotLines[2].update({ value: 5 });
    chart.redraw();
    assert.notStrictEqual(
        axis.plotLines[2].label.x,
        axis.plotLines[2].label.alignAttr.x,
        'The HTML label has not reached its destination yet'
    );
    assert.strictEqual(
        axis.plotLines[2].label.newOpacity,
        0,
        'A label moving into overlap is hidden'
    );
    axis.plotLines[2].update({ value: 7 });
    chart.redraw();
    assert.strictEqual(
        axis.plotLines[2].label.newOpacity,
        1,
        'A label moving away from overlap is shown'
    );
});

QUnit.test(
    'Soft update',
    assert => {
        const chart = Highcharts.chart('container', {
            xAxis: {
                plotBands: [
                    {
                        from: 2,
                        to: 3,
                        color: 'green'

                    },
                    {
                        from: 4,
                        to: 5,
                        color: 'blue'
                    }
                ]
            },
            series: [{
                data: [1, 3, 2, 4, 3, 5, 4]
            }]
        });

        const [greenBand, blueBand] = chart.xAxis[0].plotBands;

        // Update one to one without id
        chart.update({
            xAxis: {
                plotBands: [
                    {
                        from: 1
                    },
                    {
                        from: 3
                    }
                ]
            }
        });

        assert.strictEqual(
            chart.xAxis[0].plotBands.length,
            2,
            'There should be two plot bands after update'
        );
        assert.strictEqual(
            chart.xAxis[0].plotBands[0],
            greenBand,
            'The first plot band should be the same instance'
        );
        assert.ok(
            chart.xAxis[0].plotBands[0].options ===
            chart.xAxis[0].options.plotBands[0],
            'The axis options should be kept in sync with the plot band options'
        );
        assert.strictEqual(
            chart.xAxis[0].plotBands[1],
            blueBand,
            'The second plot band should be the same instance'
        );
        assert.strictEqual(
            greenBand.options.from,
            1,
            'The "from" option of the first plot band should be updated'
        );
        assert.strictEqual(
            blueBand.options.from,
            3,
            'The "from" option of the second plot band should be updated'
        );

        // Chart/Axis update with no relevant changes
        chart.update({
            xAxis: {
                title: {
                    text: 'New title'
                }
            }
        });
        assert.strictEqual(
            chart.xAxis[0].plotBands.length,
            2,
            'There should be two plot bands after update'
        );
        assert.strictEqual(
            chart.xAxis[0].plotBands[0],
            greenBand,
            'The first plot band should be the same instance'
        );
        assert.strictEqual(
            chart.xAxis[0].plotBands[1],
            blueBand,
            'The second plot band should be the same instance'
        );

        // Update without id, add plot band
        chart.update({
            xAxis: {
                plotBands: [
                    {
                        to: 2
                    },
                    {
                        from: 4
                    },
                    {
                        from: 2.5,
                        to: 3.5,
                        color: 'red'
                    }
                ]
            }
        });
        assert.strictEqual(
            chart.xAxis[0].plotBands.length,
            3,
            'There should be three plot bands after update'
        );
        assert.strictEqual(
            chart.xAxis[0].plotBands[0],
            greenBand,
            'The first plot band should be the same instance'
        );
        assert.strictEqual(
            chart.xAxis[0].plotBands[1],
            blueBand,
            'The second plot band should be the same instance'
        );

        // Update without id, remove plot band
        chart.update({
            xAxis: {
                plotBands: [{}, {}]
            }
        });
        assert.strictEqual(
            chart.xAxis[0].plotBands.length,
            2,
            'There should be two plot bands after update'
        );
        assert.strictEqual(
            chart.xAxis[0].plotBands[0],
            greenBand,
            'The first plot band should be the same instance'
        );
        assert.strictEqual(
            chart.xAxis[0].plotBands[1],
            blueBand,
            'The second plot band should be the same instance'
        );

        chart.xAxis[0].plotBands[1].id = 'blue-band';

        // Update with id, remove unidentified plot band
        chart.update({
            xAxis: {
                plotBands: [
                    {
                        id: 'blue-band',
                        color: 'lightblue'
                    }
                ]
            }
        });
        assert.strictEqual(
            chart.xAxis[0].plotBands.length,
            1,
            'There should be one plot band after update'
        );
        assert.strictEqual(
            chart.xAxis[0].plotBands[0],
            blueBand,
            'The plot band should be the same instance'
        );
        assert.strictEqual(
            blueBand.svgElem.element.getAttribute('fill'),
            'lightblue',
            'The "color" option of the plot band should be updated'
        );

        // Update without id should match id'ed band
        chart.update({
            xAxis: {
                plotBands: [
                    {
                        from: 3
                    }
                ]
            }
        });
        assert.strictEqual(
            chart.xAxis[0].plotBands.length,
            1,
            'There should be one plot band after update'
        );
        assert.strictEqual(
            chart.xAxis[0].plotBands[0],
            blueBand,
            'The plot band should be the same instance'
        );
        assert.strictEqual(
            blueBand.options.from,
            3,
            'The "from" option of the plot band should be updated'
        );

        // Remove all plot bands
        chart.xAxis[0].removePlotBand('blue-band');
        assert.strictEqual(
            chart.xAxis[0].plotBands.length,
            0,
            'There should be no plot bands after removePlotBand'
        );
        assert.strictEqual(
            chart.xAxis[0].options.plotBands.length,
            0,
            'The axis options should be kept in sync with the plot band options'
        );
    }
);

QUnit.test(
    '#25527: Axis update should not mutate plot lines and bands options',
    assert => {
        const plotBands = [{
                id: 'band1',
                from: 1,
                to: 2,
                label: { text: 'A' }
            }, {
                id: 'band2',
                from: 3,
                to: 4
            }],
            plotLines = [{ value: 5 }],
            otherBands = [
                { from: 0, to: 1 },
                { from: 5, to: 6 },
                { from: 6, to: 7 }
            ],
            snapshot = () => JSON.stringify(
                { plotBands, plotLines, otherBands }
            ),
            original = snapshot(),
            chart = Highcharts.chart('container', {
                xAxis: { plotBands, plotLines },
                series: [{
                    data: [1, 3, 2, 4, 3, 5, 4]
                }]
            }),
            axis = chart.xAxis[0];

        // Switch from the initial set directly to another one and back
        axis.update({ plotBands: otherBands });
        axis.update({ plotBands });
        assert.deepEqual(
            axis.plotBands.map(p => [p.options.from, p.options.to]),
            [[1, 2], [3, 4]],
            'Initial plot bands should be restored after switching sets'
        );
        assert.strictEqual(
            snapshot(),
            original,
            'User options should not be mutated when switching from the ' +
            'initial set'
        );

        for (let i = 1; i <= 2; i++) {
            axis.update({ plotBands: [], plotLines: [] });
            assert.strictEqual(
                axis.plotBands.length + axis.plotLines.length,
                0,
                `Plot lines and bands should be hidden, toggle ${i}`
            );

            axis.update({ plotBands, plotLines });
            assert.strictEqual(
                axis.plotBands.length,
                2,
                `Plot bands should be restored, toggle ${i}`
            );
            assert.strictEqual(
                axis.plotLines.length,
                1,
                `Plot lines should be restored, toggle ${i}`
            );
        }

        axis.update({ plotBands: otherBands });
        axis.update({ plotBands });
        assert.strictEqual(
            axis.plotBands.length,
            2,
            'Plot bands should be restored after switching between sets'
        );
        assert.strictEqual(
            snapshot(),
            original,
            'User options should not be mutated by axis updates'
        );

        axis.removePlotBand('band1');
        axis.addPlotBand({ from: 6, to: 7 });
        assert.deepEqual(
            axis.options.plotBands.map(o => o.from),
            [3, 6],
            'Axis options should be kept in sync with the plot bands'
        );
        assert.strictEqual(
            snapshot(),
            original,
            'User options should not be mutated by removePlotBand and ' +
            'addPlotBand'
        );
    }
);

QUnit.test(
    '#6257: Plot band reaching outside the axis is clipped, not fitted',
    function (assert) {
        const chart = Highcharts.chart('container', {
                xAxis: {
                    max: 8,
                    min: 0,
                    plotBands: [{
                        from: 7,
                        label: {
                            text: 'Cut'
                        },
                        to: 12
                    }]
                },
                yAxis: {
                    max: 8,
                    min: 0,
                    plotBands: [{
                        from: -5,
                        to: 3
                    }]
                },
                series: [{
                    data: [1, 2, 3]
                }]
            }),
            xAxis = chart.xAxis[0],
            yAxis = chart.yAxis[0],
            bands = xAxis.plotBands,
            // Rendered band corners, index 1 for x and 2 for y
            corners = (band, index) => band.svgElem.pathArray
                .filter(segment => segment.length === 3)
                .map(segment => segment[index]);

        assert.close(
            Math.max(...corners(bands[0], 1)),
            xAxis.toPixels(12),
            1,
            'A band reaching past the max should keep its real coordinates, ' +
                'so that a gradient fill spans the full band'
        );

        assert.ok(
            bands[0].svgElem.element.getAttribute('clip-path'),
            'The band should be clipped to the axis instead of being fitted'
        );

        const labelBox = bands[0].label.getBBox();

        assert.ok(
            labelBox.x + labelBox.width / 2 < xAxis.pos + xAxis.len,
            'The label of a cut band should stay within the visible part'
        );

        assert.close(
            Math.max(...corners(yAxis.plotBands[0], 2)),
            yAxis.toPixels(-5),
            1,
            'A band on a vertical axis should keep its real coordinates too'
        );

        chart.setSize(400, 300, false);

        assert.close(
            Number(xAxis.plotBandClip.attr('width')),
            xAxis.len,
            1,
            'The clip should follow the axis when the chart is resized'
        );
    }
);

QUnit.test(
    '#6257: Plot band clip across a scrollable plot area',
    function (assert) {
        const chart = Highcharts.chart('container', {
                chart: {
                    height: 300,
                    scrollablePlotArea: {
                        minHeight: 500
                    }
                },
                xAxis: {
                    plotBands: [{
                        from: -1,
                        to: 2
                    }]
                },
                series: [{
                    data: [1, 2, 3]
                }]
            }),
            axis = chart.xAxis[0];

        assert.ok(
            Number(axis.plotBandClip.attr('height')) >=
                chart.plotTop + chart.plotHeight,
            'The clip should not cut the band where the plot area reaches ' +
                'below the chart height'
        );
    }
);
QUnit.test('Plot band labels', function (assert) {
    let chart;
    const options = {
        chart: {
            width: 600
        },
        xAxis: {
            plotBands: [
                {
                    from: 5,
                    to: 6,
                    color: Highcharts.getOptions().colors[0],
                    label: {
                        text: 'Before'
                    }
                },
                {
                    from: 12,
                    to: 13,
                    color: Highcharts.getOptions().colors[2],
                    label: {
                        text: 'Within'
                    }
                },
                {
                    from: 25,
                    to: 26,
                    color: Highcharts.getOptions().colors[3],
                    label: {
                        text: 'After'
                    }
                }
            ],
            plotLines: [
                {
                    value: 11,
                    label: {
                        text: 'Abcdef',
                        x: 0,
                        useHTML: true
                    }
                }
            ]
        },

        yAxis: {
            plotLines: [{
                value: 4,
                label: {
                    text: 'Big text',
                    useHTML: true,
                    style: {
                        fontSize: '2em'
                    },
                    align: 'right'
                }
            }, {
                value: 5,
                label: {
                    text: 'Small text',
                    useHTML: true,
                    align: 'right'
                }
            }]
        },

        series: [
            {
                data: [1, 2, 3, 4, 5, 6, 7],
                pointStart: 10
            }
        ]
    };

    // Create the Highcharts chart
    chart = Highcharts.chart('container', options);

    assert.equal(
        typeof chart.xAxis[0].plotBands[0].label,
        'undefined',
        'Highcharts - before'
    );
    assert.equal(
        typeof chart.xAxis[0].plotBands[1].label,
        'object',
        'Highcharts - within'
    );
    assert.equal(
        typeof chart.xAxis[0].plotBands[2].label,
        'undefined',
        'Highcharts - after'
    );

    const line = chart.xAxis[0].plotLines[0].svgElem.getBBox(),
        label = chart.xAxis[0].plotLines[0].label;

    assert.close(
        line.x,
        label.x,
        1,
        'HTML label should be placed (x-pos) near the plot line (#20792).'
    );

    // Create the Highcharts Stock chart
    chart = Highcharts.stockChart('container', options);

    assert.equal(
        typeof chart.xAxis[0].plotBands[0].label,
        'undefined',
        'Label less than x axis should not be rendered'
    );
    assert.equal(
        typeof chart.xAxis[0].plotBands[1].label,
        'object',
        'Label within x axis should be rendered'
    );
    assert.equal(
        typeof chart.xAxis[0].plotBands[2].label,
        'undefined',
        'Label greater than x axis should not be rendered'
    );

    assert.close(
        chart.yAxis[0].plotLines[0].label.element
            .getBoundingClientRect()
            .right,
        chart.yAxis[0].plotLines[1].label.element
            .getBoundingClientRect()
            .right,
        1,
        'Font size should be considered when laying out label (#19488)'
    );
});

QUnit.test('NaN in label position (#7175)', function (assert) {
    var chart = new Highcharts.Chart({
        chart: {
            renderTo: 'container'
        },
        xAxis: {
            plotBands: [
                {
                    // mark the weekend
                    color: '#FCFFC5',
                    from: Date.UTC(2010, 0, 2),
                    to: Date.UTC(2010, 0, 4),
                    label: {
                        text: 'Plot band'
                    }
                }
            ],
            tickInterval: 24 * 3600 * 1000, // one day
            type: 'datetime'
        },

        series: [
            {
                data: [
                    29.9,
                    71.5,
                    56.4,
                    69.2,
                    144.0,
                    176.0,
                    135.6,
                    148.5,
                    216.4
                ],
                pointStart: Date.UTC(2010, 0, 1),
                pointInterval: 24 * 3600 * 1000
            }
        ]
    });

    assert.notEqual(
        chart.container.innerHTML.indexOf('Plot band'),
        -1,
        'Label added successfully'
    );
    assert.strictEqual(chart.container.innerHTML.indexOf('NaN'), -1, 'No NaN');

    chart.series[0].hide();

    assert.strictEqual(chart.container.innerHTML.indexOf('NaN'), -1, 'No NaN');
});

QUnit.test(
    'Events should be bound to all plotBands (#6166) and plotLines (#10302).',
    function (assert) {
        var clicked,
            plotLineReference,
            cfg = {
                xAxis: {
                    min: 20,
                    max: 50,
                    plotBands: [
                        {
                            color: '#FCFFC5',
                            from: 0,
                            to: 11,
                            id: 'plotband-1',
                            events: {
                                click: function () {
                                    clicked = 'plotBand';
                                }
                            }
                        }
                    ]
                },
                series: [
                    {
                        data: [
                            [1, 20],
                            [11, 20],
                            [21, 25],
                            [41, 28]
                        ]
                    }
                ]
            },
            chart = Highcharts.stockChart('container', cfg);

        chart.xAxis[0].setExtremes(0, 10);

        var controller = new TestController(chart);
        controller.click(100, 100);

        assert.deepEqual(clicked, 'plotBand', 'Click event fired on plot band');

        // #10302
        chart.xAxis[0].setExtremes(20, 50);
        chart.update({
            xAxis: {
                plotLines: [
                    {
                        value: 5,
                        width: 20,
                        color: 'black',
                        zIndex: 1,
                        events: {
                            click: function () {
                                plotLineReference = this;
                                clicked = 'plotLine';
                            }
                        }
                    }
                ]
            }
        });

        chart.xAxis[0].setExtremes(0, 40);
        controller.click(85, 100);

        assert.deepEqual(clicked, 'plotLine', 'Click event fired on plot line');

        assert.ok(
            plotLineReference === chart.xAxis[0].plotLines[0],
            'Plot line event context should be corresponding plot line object.'
        );
    }
);

QUnit.test('Plotbands in stock', assert => {

    const chart = Highcharts.stockChart('container', {
        series: [{
            data: Array.from({ length: 50 }, () => 1),
            showInNavigator: false
        }],
        xAxis: {
            min: 10,
            max: 30
        },
        navigator: {
            xAxis: {
                min: 0,
                max: 50,
                plotBands: [{
                    from: 10,
                    to: 14,
                    color: 'red'
                }]
            }
        }
    });
    const xAxis = chart.xAxis[1];
    assert.strictEqual(
        xAxis.plotBands[0].svgElem.pathArray[0][2],
        xAxis.top,
        'The plotBand on navigator should be positioned on corresponding yAxis'
    );
});

QUnit.test('PlotBand on main axis when navigator yAxis has id', assert => {

    const chart = Highcharts.stockChart('container', {
        xAxis: {
            plotBands: [{
                from: 5,
                to: 10,
                color: 'yellow'
            }]
        },
        navigator: {
            yAxis: {
                id: 'nav-ABC'
            }
        },

        series: [{
            data: Array.from({ length: 15 }, () => 1)
        }]
    });
    const xAxis = chart.xAxis[0];

    assert.strictEqual(
        xAxis.plotBands[0].svgElem.pathArray.length,
        5,
        'The plotband should only have 1 box'
    );
});
