QUnit.test('Bubble legend ranges', function (assert) {
    const chart = Highcharts.chart('container', {
        legend: {
            align: 'right',
            layout: 'vertical',
            bubbleLegend: {
                enabled: true,
                legendIndex: 0
            }
        },

        series: [
            {
                type: 'bubble',
                data: [
                    [1, 1, 1],
                    [2, 2, 2]
                ]
            }
        ]
    });

    // Check if there is only one bubble-legend
    assert.strictEqual(
        chart.legend.allItems.length,
        2,
        'Bubble legend correctly added with map module (#10101)'
    );

    chart.legend.update({
        bubbleLegend: {
            legendIndex: 1
        }
    });

    assert.strictEqual(
        chart.legend.allItems[1].ranges.length === 3,
        true,
        'Bubble legend was properly positioned'
    );

    const bubbleLegendItem = chart.legend.bubbleLegend.legendItem.group,
        seriesItem = chart.legend.allItems[0].legendItem.group;

    assert.strictEqual(
        bubbleLegendItem.translateY > seriesItem.translateY &&
            bubbleLegendItem.translateX === seriesItem.translateX,
        true,
        'The legend layout is correct'
    );

    chart.setSize(400, 500);

    assert.close(
        chart.legend.allItems[1].ranges[0].radius,
        chart.series[0].points[1].marker.radius,
        1,
        'Correct bubble legend sizes after changing chart size'
    );

    chart.legend.update({
        floating: true
    });

    assert.close(
        chart.legend.allItems[1].ranges[0].radius,
        chart.series[0].points[1].marker.radius,
        1,
        'Correct bubble legend sizes with floating legend'
    );

    chart.legend.update({
        enabled: false
    });

    assert.strictEqual(
        !chart.legend.bubbleLegend.legendItem,
        true,
        'Bubble legend was properly disabled with the legend'
    );

    chart.addSeries({
        type: 'bubble',
        data: [
            [1, 4, 4],
            [2, 5, 5]
        ]
    }, false);

    chart.legend.update({
        enabled: true,
        floating: false,
        events: {
            itemClick(e) {
                if (e.legendItem.index === 1) {
                    e.preventDefault();
                }
            }
        }
    });

    chart.series[1].legendItem.group.element.dispatchEvent(new Event('click'));
    chart.series[0].legendItem.group.element.dispatchEvent(new Event('click'));

    assert.ok(
        true,
        `There shouldn't be any error in the console, when one series
        legendItemClick has prevented the event and we click both legend
        items (#14080).`
    );

    assert.notOk(
        isNaN(chart.legend.bubbleLegend.legendItem.labelHeight),
        `Bubble legend should work correctly, when one series
        legendItemClick has prevented the event and we click both legend
        items (#14080).`
    );

    assert.notOk(
        isNaN(chart.legend.bubbleLegend.legendItem.labelWidth),
        `Bubble legend should work correctly, when one series
        legendItemClick has prevented the event and we click both legend
        items (#14080).`
    );
});

QUnit.test('Negative values (#9678)', function (assert) {
    assert.expect(0); // Only expect it not to fail
    Highcharts.chart('container', {
        chart: {
            type: 'bubble'
        },

        legend: {
            bubbleLegend: {
                enabled: true
            }
        },

        series: [
            {
                data: [
                    { x: 1, y: 1, z: -1 },
                    { x: 2, y: 2, z: -2 }
                ]
            }
        ]
    });
});

QUnit.test('Bubble legend with maps', function (assert) {
    const chart = Highcharts.mapChart('container', {
        colorAxis: {},
        legend: {
            bubbleLegend: {
                enabled: true
            }
        },
        series: [{
            mapData: Highcharts.maps['countries/bn/bn-all'],
            data: [
                ['bn-tu', 10],
                ['bn-be', 20]
            ]
        }, {
            type: 'mapbubble',
            mapData: Highcharts.maps['countries/bn/bn-all'],
            keys: ['hc-key', 'z', 'x', 'y'],
            data: [
                ['bn-tu', 10, 2, 3],
                ['bn-be', 20]
            ]
        }]
    });

    assert.strictEqual(
        Object.keys(chart.yAxis[0].ticks).length,
        0,
        'Grid lines and ticks should not be rendered (#11448).'
    );

    const legendBoxBeforeRedraw = chart.legend.contentGroup.getBBox();

    chart.redraw();

    assert.ok(
        chart.legend.contentGroup.getBBox().y === legendBoxBeforeRedraw.y,
        `Vertical position of legend shouldn't be changd after chart redraw
        (#20710).`
    );

    assert.strictEqual(
        chart.xAxis[0].axisGroup,
        void 0,
        `Axis shouldn't be created for map series, mapbubble series and bubble
        legend map chart (#20948).`
    );
});

QUnit.test(
    'No empty legend item or undefined classes (#25794)',
    function (assert) {
        const chart = Highcharts.chart('container', {
            chart: {
                type: 'bubble'
            },
            legend: {
                bubbleLegend: {
                    enabled: true
                }
            },
            series: [{
                name: 'Laptops',
                data: [
                    [899, 4.2, 42],
                    [1299, 4.5, 61],
                    [649, 3.9, 80],
                    [1599, 4.7, 38]
                ]
            }, {
                name: 'Tablets',
                data: [
                    [329, 4.1, 10],
                    [499, 4.4, 22],
                    [799, 4.6, 27]
                ]
            }]
        });

        const getItems = () => Array.from(
            chart.container.querySelectorAll('.highcharts-legend-item')
        );

        let items = getItems();

        assert.strictEqual(
            items.length,
            3,
            'Legend should contain one bubble legend item and two series items.'
        );
        items.forEach(item => {
            const cls = item.getAttribute('class') || '';
            assert.strictEqual(
                cls.indexOf('undefined'),
                -1,
                `Legend item class should not contain "undefined": ${cls}`
            );
            assert.ok(
                item.getBBox().width > 0,
                'Legend item should not have zero width.'
            );
        });
        assert.ok(
            chart.legend.bubbleLegend.legendItem.group.element.classList
                .contains('highcharts-bubble-legend'),
            'Bubble legend group should carry highcharts-bubble-legend class.'
        );

        // Hiding a series should not leave an empty legend item or undefined
        // classes.
        chart.series[0].hide();
        items = getItems();
        assert.strictEqual(
            items.length,
            3,
            'Legend item count remains 3 after hiding a series.'
        );
        items.forEach(item => {
            const cls = item.getAttribute('class') || '';
            assert.strictEqual(
                cls.indexOf('undefined'),
                -1,
                `Legend item class after hide has no "undefined": ${cls}`
            );
        });

        // Bubble series with only null z values should not draw an empty or
        // broken bubble legend item.
        chart.update({
            series: [{
                data: [[1, 1, null], [2, 2, null]]
            }, {
                data: []
            }]
        });
        assert.strictEqual(
            getItems().length,
            2,
            'Only series legend items are rendered when no numeric z exists.'
        );
    }
);
