// Tests that ARIA attribs and screen reader information section have been added
QUnit.test('Basic accessible chart', function (assert) {
    var chart = Highcharts.chart('container', {
            series: [
                {
                    data: [1, 2, 3, 4, 5, 6]
                }
            ]
        }),
        point = chart.series[0].points[0];

    assert.ok(
        point.graphic.element.getAttribute('aria-label'),
        'There be ARIA on point'
    );

    assert.ok(
        chart.accessibility.components.infoRegions.screenReaderSections.before
            .element.textContent.length,
        'There be screen reader region'
    );
});

QUnit.test('Accessible chart with multiple series', function (assert) {
    var chart = Highcharts.chart('container', {
            series: [
                {
                    data: [1, 2, 3, 4, 5, 6]
                },
                {
                    data: [4, 2, 3, 1, 5, 2]
                }
            ]
        }),
        point = chart.series[0].points[0];

    assert.ok(
        point.graphic.element.getAttribute('aria-label'),
        'There be ARIA on point'
    );

    assert.ok(
        point.graphic.element.parentNode.getAttribute('aria-label'),
        'There be ARIA on series'
    );
});

QUnit.test('Empty chart', function (assert) {
    var chart = Highcharts.chart('container', {});
    assert.ok(
        chart.accessibility.components.infoRegions.screenReaderSections.before
            .element.textContent.length,
        'There be screen reader region'
    );
});

// Pie charts are treated somewhat differently, so do a separate test for these
QUnit.test('Accessible pie', function (assert) {
    var chart = Highcharts.chart('container', {
            series: [
                {
                    type: 'pie',
                    data: [1, 2, 3, 4, 5, 6]
                }
            ]
        }),
        point = chart.series[0].points[0];

    assert.ok(
        point.graphic.element.getAttribute('aria-label'),
        'There be ARIA on point'
    );

    assert.ok(
        chart.accessibility.components.infoRegions.screenReaderSections.before
            .element.textContent.length,
        'There be screen reader region'
    );
});

QUnit.test('No information region', function (assert) {
    var chart = Highcharts.chart('container', {
        accessibility: {
            screenReaderSection: {
                beforeChartFormat: ''
            }
        },
        series: [{ data: [1, 2, 3] }]
    });

    assert.notOk(
        chart.accessibility.components.infoRegions
            .screenReaderSections.before.element,
        'There is no before screen reader region'
    );
    assert.ok(
        chart.accessibility.components.infoRegions
            .screenReaderSections.after.element,
        'There is an after screen reader region'
    );

    chart.update({
        accessibility: {
            screenReaderSection: {
                afterChartFormat: ''
            }
        }
    });

    assert.notOk(
        chart.accessibility.components.infoRegions
            .screenReaderSections.after.element,
        'There is no after screen reader region after update'
    );
});


QUnit.test('Proxy region', function (assert) {
    var chart = Highcharts.chart('container', {
        series: [{ data: [1, 2, 3] }]
    });

    function testProxyRegions(msgAdd) {
        assert.ok(
            chart.accessibility.proxyProvider.beforeChartProxyPosContainer,
            'There is a before proxy region' + msgAdd
        );
        assert.ok(
            chart.accessibility.proxyProvider.afterChartProxyPosContainer,
            'There is an after proxy region' + msgAdd
        );
        assert.strictEqual(
            chart.container.querySelectorAll(
                '.highcharts-a11y-proxy-container-before'
            ).length, 1,
            'The is only one before proxy region' + msgAdd
        );
        assert.strictEqual(
            chart.container.querySelectorAll(
                '.highcharts-a11y-proxy-container-after'
            ).length, 1,
            'The is only one after proxy region' + msgAdd
        );
    }

    testProxyRegions();

    chart.update({
        accessibility: {
            screenReaderSection: {
                afterChartFormat: 'Anything'
            }
        }
    });

    testProxyRegions(' after update');
});

QUnit.test('Describing series which is grouped', function (assert) {
    const chart = Highcharts.stockChart('container', {
        series: [
            {
                type: 'column',
                data: Array.from({ length: 1000 }, () => Math.random() * 100),
                pointInterval: 24 * 36e5,
                dataGrouping: {
                    enabled: true,
                    forced: true
                }
            }
        ]
    });

    assert.ok(
        chart.series[0].group.element.getAttribute('aria-label'),
        'Group element has ariaLabel.'
    );
});

QUnit.test('Point description with y-axis categories, #25733', assert => {
    const chart = Highcharts.chart('container', {
            chart: {
                type: 'heatmap'
            },
            tooltip: {
                valueSuffix: ' units'
            },
            xAxis: {
                categories: ['Mon', 'Tue']
            },
            yAxis: {
                categories: ['Morning', 'Late<br/>evening']
            },
            series: [{
                name: 'Rentals',
                data: [[0, 0, 120], [1, 1, 72]]
            }]
        }),
        getDescription = index => chart.series[0].points[index].graphic.element
            .getAttribute('aria-label');

    assert.strictEqual(
        getDescription(0),
        'Mon, y: Morning, value: 120 units. Rentals.',
        'The y category should be described by name, without suffix'
    );

    assert.strictEqual(
        getDescription(1),
        'Tue, y: Late evening, value: 72 units. Rentals.',
        'Line breaks should be removed from the y category'
    );

    chart.yAxis[0].update({ categories: null });

    assert.strictEqual(
        getDescription(0),
        'Mon, y: 0 units, value: 120 units. Rentals.',
        'The y value should be described on an axis without categories'
    );
});
