QUnit.test('Stock chart specific options in setOptions', function (assert) {
    const xAxis = Highcharts.defaultOptions.xAxis;
    let chart;

    Highcharts.defaultOptions.xAxis = Highcharts.merge(xAxis);

    chart = Highcharts.stockChart('container', {
        series: [{
            data: [1, 2, 3]
        }]
    });

    assert.strictEqual(
        !!chart.navigator && !!chart.scrollbar && !!chart.rangeSelector,
        true,
        'navigator, scrollbar, rangeSelector enabled'
    );

    Highcharts.setOptions({
        scrollbar: {
            enabled: false
        },
        navigator: {
            enabled: false
        },
        rangeSelector: {
            enabled: false
        },
        tooltip: {
            split: false
        },
        xAxis: {
            type: 'datetime'
        }
    });

    chart = Highcharts.stockChart('container', {
        series: [{
            data: [1, 2, 3]
        }]
    });

    assert.strictEqual(
        !chart.navigator && !chart.scrollbar && !chart.rangeSelector,
        true,
        'navigator, scrollbar, rangeSelector disabled'
    );
    chart.series[0].points[0].onMouseOver();

    assert.strictEqual(
        chart.tooltip.split,
        false,
        'The instantiated tooltip should not be split (#7307)'
    );

    assert.strictEqual(
        typeof chart.xAxis[0].dateTime,
        'object',
        'The axis should have dateTime props'
    );

    // Skip this. Default options for corresponding index has never been
    // properly supported, and is now removed. The default options/setOptions
    // should have only a single object for xAxis, yAxis and colorAxis.
    /*
    assert.strictEqual(
        chart.yAxis[0].options.title.text,
        'Custom title',
        'Axis option set as array should apply to corresponding index (#7690)'
    );
    */

    Highcharts.stockChart('container', {
        navigator: {
            enabled: false
        },
        scrollbar: {
            enabled: false
        },
        rangeSelector: {
            enabled: false
        },
        series: [{
            data: [1, 2, 3]
        }]
    });

    assert.strictEqual(
        !chart.navigator && !chart.scrollbar && !chart.rangeSelector,
        true,
        'navigator, scrollbar, rangeSelector disabled'
    );

    // Reset to defaults
    delete Highcharts.defaultOptions.scrollbar.enabled;
    delete Highcharts.defaultOptions.navigator.enabled;
    Highcharts.defaultOptions.rangeSelector.enabled = undefined;
    delete Highcharts.defaultOptions.tooltip.split;
    Highcharts.defaultOptions.xAxis = xAxis;

});

QUnit.test(
    'plotOptions[type] set through setOptions should trump ' +
    'plotOptions.series (#20716).',
    function (assert) {
        Highcharts.setOptions({
            plotOptions: {
                series: {
                    custom: { origin: 'global-series' },
                    tooltip: { followPointer: false }
                },
                pie: {
                    custom: { origin: 'global-pie' }
                }
            }
        });

        assert.strictEqual(
            Highcharts.chart('container', {
                series: [{
                    type: 'pie',
                    data: [1, 2, 3]
                }]
            }).series[0].options.custom.origin,
            'global-pie',
            'Global plotOptions.pie should trump global plotOptions.series ' +
            '(#20716)'
        );

        assert.strictEqual(
            Highcharts.stockChart('container', {
                plotOptions: {
                    series: {
                        marker: { enabled: true }
                    }
                },
                series: [{
                    data: [1, 2, 3]
                }]
            }).series[0].options.marker.enabled,
            true,
            'Stock type defaults should not override chart plotOptions.series'
        );

        const removeSetOptions = Highcharts.addEvent(
            Highcharts.Series,
            'setOptions',
            function (e) {
                e.plotOptions.series.custom = { origin: 'event-series' };
            }
        );
        assert.strictEqual(
            Highcharts.chart('container', {
                series: [{
                    type: 'pie',
                    data: [1, 2, 3]
                }]
            }).series[0].options.custom.origin,
            'event-series',
            'Set options event series defaults should be preserved'
        );
        removeSetOptions();

        assert.strictEqual(
            Highcharts.chart('container', {
                series: [{
                    type: 'pie',
                    data: [1, 2, 3]
                }]
            }).series[0].tooltipOptions.followPointer,
            false,
            'Global plotOptions.series should trump built in type tooltip ' +
            'options (#20716)'
        );

        assert.strictEqual(
            Highcharts.seriesTypes.pie.defaultOptions.custom,
            undefined,
            'Global options should not mutate the series factory defaults'
        );

        Highcharts.defaultOptions.plotOptions.pie.custom.origin =
            'mutated-global-pie';

        assert.strictEqual(
            Highcharts.chart('container', {
                series: [{
                    type: 'pie',
                    data: [1, 2, 3]
                }]
            }).series[0].options.custom.origin,
            'mutated-global-pie',
            'Direct global option mutations should not use stale derived state'
        );

        assert.strictEqual(
            Highcharts.chart('container', {
                plotOptions: {
                    series: {
                        custom: { origin: 'instance-series' }
                    }
                },
                series: [{
                    type: 'pie',
                    data: [1, 2, 3]
                }]
            }).series[0].options.custom.origin,
            'instance-series',
            'Instance plotOptions.series should still beat the global ' +
            'plotOptions.pie set through setOptions'
        );

        // Reset the merged defaults
        delete Highcharts.defaultOptions.plotOptions.series.custom;
        delete Highcharts.defaultOptions.plotOptions.series.tooltip;
        delete Highcharts.defaultOptions.plotOptions.pie.custom;
    }
);

QUnit.test(
    'plotOptions.series set through setOptions should trump built in type ' +
    'defaults (#20716)',
    function (assert) {
        Highcharts.setOptions({
            plotOptions: {
                series: {
                    animation: false
                }
            }
        });

        assert.strictEqual(
            Highcharts.chart('container', {
                series: [{
                    type: 'pie',
                    data: [1, 2, 3]
                }]
            }).series[0].options.animation,
            false,
            'User set plotOptions.series should override the built in ' +
            'plotOptions.pie defaults'
        );
    }
);

QUnit.test(
    'Re-registering a series type should not leave stale global user ' +
    'plotOptions behind (#20716)',
    function (assert) {
        const type = 'regressionprobe';

        function register(origin) {
            Highcharts.seriesType(type, 'line', {
                custom: { origin: origin }
            }, {});
        }

        register('first');

        // Stored as a difference against the defaults snapshotted at
        // registration.
        Highcharts.setOptions({
            plotOptions: {
                regressionprobe: {
                    custom: { origin: 'global' }
                }
            }
        });

        // Registering again retakes the snapshot, so the old difference no
        // longer describes anything the user asked for.
        register('second');

        assert.strictEqual(
            Highcharts.chart('container', {
                series: [{
                    type: type,
                    data: [1, 2, 3]
                }]
            }).series[0].options.custom.origin,
            'second',
            'Re-registering a type should not leave a stale global user ' +
            'plotOptions entry behind (#20716)'
        );

        delete Highcharts.defaultOptions.plotOptions[type];
        delete Highcharts.seriesTypes[type];
    }
);
