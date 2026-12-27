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

QUnit.test('Screen reader title updates on setTitle and respects useHTML filtering', function (assert) {
    const chart = Highcharts.chart('container', {
        title: { text: 'Old title' },
        series: [{ data: [1, 3, 2] }]
    });

    chart.setTitle({ text: 'New title' });

    const beforeRegion = chart.accessibility.components.infoRegions
        .screenReaderSections.before.element;
    assert.strictEqual(
        beforeRegion.querySelector('h1, h2, h3, h4, h5, h6').textContent,
        'New title',
        'Screen reader heading updates after chart.setTitle'
    );
    assert.ok(
        chart.renderTo.getAttribute('aria-label').indexOf('New title') > -1,
        'Chart container aria-label updates after chart.setTitle'
    );

    let a11yUpdates = 0;
    Highcharts.addEvent(chart, 'afterA11yUpdate', function () {
        a11yUpdates++;
    });
    chart.redraw();
    assert.strictEqual(
        a11yUpdates,
        0,
        'chart.redraw() without title change does not trigger afterA11yUpdate'
    );

    const htmlChart = Highcharts.chart('container', {
        title: {
            text: 'Production <marquee>moving</marquee> <u>under</u> end',
            useHTML: true
        },
        series: [{ data: [1, 3, 2] }]
    });

    const htmlBeforeRegion = htmlChart.accessibility.components.infoRegions
        .screenReaderSections.before.element;
    const expectedText = htmlChart.title.element.textContent;
    assert.strictEqual(
        htmlBeforeRegion.querySelector('h1, h2, h3, h4, h5, h6').textContent,
        expectedText,
        'Screen reader heading matches sanitized useHTML title'
    );
    assert.strictEqual(
        htmlChart.renderTo.getAttribute('aria-label').indexOf('moving'),
        -1,
        'Chart container aria-label omits text from filtered HTML tags'
    );
});
