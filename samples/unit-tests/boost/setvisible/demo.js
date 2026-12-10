QUnit.test('Boosted series show/hide', function (assert) {
    const s = Highcharts.chart('container', {
        series: [{
            boostThreshold: 1,
            data: [1, 3],
            visible: false
        }, {
            data: [4, 2]
        }]
    }).series[0];
    const blankPixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

    assert.strictEqual(
        s.boost.target.attr('href'),
        blankPixel,
        'Empty image for the initially hidden series'
    );

    s.show();

    assert.notStrictEqual(
        s.boost.target.attr('href'),
        blankPixel,
        'Painted image for the visible series'
    );

    s.hide();
    assert.strictEqual(
        s.boost.target.attr('href'),
        blankPixel,
        'Empty image for the dynamically hidden series'
    );
});

QUnit.test('Boosted and not boosted series - visibility', function (assert) {
    const chart = Highcharts.chart('container', {
        series: [
            {
                boostThreshold: 1000,
                data: [10, 3]
            },
            {
                boostThreshold: 1,
                data: [5, 10]
            }
        ]
    });
    const series = chart.series[0];

    series.hide();
    series.show();
    series.hide();

    assert.strictEqual(
        series.markerGroup.attr('visibility'),
        'hidden',
        'Markers are hidden altogether with series even in the not boosted ' +
        'series (#10013).'
    );
});

QUnit.test(
    'Shared boost marker group stays visible for hovered series, (#23338)',
    function (assert) {
        const chart = Highcharts.chart('container', {
            plotOptions: {
                series: {
                    boostThreshold: 1
                }
            },
            series: [{
                data: [1, 3, 2, 4, 5, 4]
            }, {
                data: [4, 2, 5, 3, 2, 1]
            }]
        });

        const visibleSeries = chart.series[1],
            controller = new TestController(chart);

        assert.strictEqual(
            chart.series[0].markerGroup,
            visibleSeries.markerGroup,
            'Boosted series should share one marker group.'
        );

        chart.series[0].hide();

        controller.moveTo(
            chart.plotLeft + visibleSeries.points[1].plotX,
            chart.plotTop + visibleSeries.points[1].plotY
        );

        assert.notStrictEqual(
            visibleSeries.markerGroup?.attr('visibility'),
            'hidden',
            'Shared marker group stays visible for the remaining series.'
        );

        assert.strictEqual(
            chart.hoverPoint?.series,
            visibleSeries,
            'Hover lands on the remaining visible boosted series.'
        );

        assert.notStrictEqual(
            visibleSeries.stateMarkerGraphic?.attr('visibility'),
            'hidden',
            'Hover marker stays visible after hiding another boosted series.'
        );

        assert.notStrictEqual(
            visibleSeries.halo?.attr('visibility'),
            'hidden',
            'Halo stays visible after hiding another boosted series.'
        );
    }
);

QUnit.test('Marker group zooming and visibility', function (assert) {
    const chart = Highcharts.chart('container', {
        chart: {
            zoomType: 'xy'
        },
        boost: {
            enabled: true
        },
        plotOptions: {
            series: {
                boostThreshold: 25,
                cropThreshold: 1
            }
        },
        series: [{
            data: [
                62, 10, 50, 41, 31, 80, 49, 90,
                84, 85, 61, 25, 67, 96, 25, 46,
                10, 11, 10, 67, 89, 16, 82, 23,
                99, 70, 34, 49, 90, 73, 56, 76,
                35, 58
            ]
        }, {
            data: [
                33, 78, 67, 46, 81, 88, 47, 74,
                78, 74, 47, 64, 79, 69, 64, 96,
                47, 76, 79, 70, 71, 32, 24, 84,
                26, 61, 76, 88, 35, 84, 72, 79,
                86, 95
            ]
        }]
    });

    const series1 = chart.series[0],
        series2 = chart.series[1],
        controller = new TestController(chart);

    controller.pan([150, 150], [300, 300]);

    assert.notStrictEqual(
        series1.markerGroup,
        undefined,
        'First series should have markerGroups'
    );

    assert.notStrictEqual(
        series2.markerGroup,
        undefined,
        'Second series should have markerGroups'
    );

    assert.notStrictEqual(
        series1.markerGroup,
        series2.markerGroup,
        'Both series should have unique markerGroups'
    );

    series2.setVisible(false);

    assert.strictEqual(
        series2.markerGroup.visibility,
        'hidden',
        'Second series markerGroup should be hidden'
    );
});

QUnit.test(
    'Hovered points are cleared after zoom, (#20330)',
    function (assert) {
        const chart = Highcharts.chart('container', {
            chart: {
                zoomType: 'xy'
            },
            boost: {
                enabled: true
            },
            plotOptions: {
                series: {
                    boostThreshold: 1,
                    cropThreshold: 1
                }
            },
            tooltip: {
                shared: true
            },
            series: [{
                data: Array.from({ length: 20 }, (_, i) => i + 1)
            }, {
                data: Array.from({ length: 20 }, (_, i) => i + 4)
            }]
        });

        const controller = new TestController(chart);

        // Simulate hover on both series
        const x = chart.xAxis[0].toPixels(1),
            y = chart.plotTop + chart.plotHeight / 2;

        chart.pointer.runPointActions({
            type: 'mousemove',
            chartX: x,
            chartY: y
        });

        assert.strictEqual(
            chart.hoverPoints.length,
            2,
            'Two points hovered'
        );

        assert.deepEqual(
            chart.hoverPoints.map(point => point.index),
            [1, 1],
            'Boosted hover points should have their data index (#25641)'
        );

        // Simulate zoom
        controller.pan([x, y], [x + 100, y + 100]);

        assert.deepEqual(
            chart.hoverPoints,
            undefined,
            'Hover points are cleared after zoom'
        );

        assert.strictEqual(
            chart.tooltip.isHidden,
            true,
            'Tooltip is hidden after zoom'
        );

        chart.zoomOut();
        chart.xAxis[0].setExtremes(10, 18);

        chart.pointer.runPointActions({
            type: 'mousemove',
            chartX: chart.xAxis[0].toPixels(14),
            chartY: y
        });

        assert.ok(
            chart.series[0].cropStart > 0,
            'The series should be cropped'
        );

        assert.deepEqual(
            chart.hoverPoints.map(point => point.index),
            [14, 14],
            'The index should count from the start of the data when cropped'
        );
    });
