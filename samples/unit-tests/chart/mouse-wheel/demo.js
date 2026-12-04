QUnit.test('Mouse wheel zoom on chart', function (assert) {

    const clock = TestUtilities.lolexInstall();

    const chart = Highcharts.stockChart('container', {
        chart: {
            zooming: {
                mouseWheel: {
                    type: 'x',
                    showResetButton: true
                }
            }
        },
        navigator: {
            enabled: false
        },
        series: [{
            pointInterval: 1000,
            type: 'column',
            data: Array.from(Array(30)).map(() => Math.random() * 10)
        }]
    });

    const { min, max } = chart.series[0].xAxis;
    const controller = new TestController(chart);

    controller.mouseWheel(200, 100, -1000);

    assert.close(
        chart.xAxis[0].min,
        5386,
        10,
        'Should zoom to retract xAxis to this on column chart (#19976)'
    );
    assert.notEqual(
        typeof chart.resetZoomButton,
        'undefined',
        'Reset zoom button should display.'
    );

    controller.mouseWheel(200, 100, 1001);

    assert.strictEqual(
        chart.xAxis[0].min,
        min,
        'Min should be back to start after wheeling out'
    );
    assert.strictEqual(
        chart.xAxis[0].max,
        max,
        'Max should be back to start after wheeling out'
    );
    assert.strictEqual(
        typeof chart.resetZoomButton,
        'undefined',
        'Reset zoom button should be removed'
    );

    // Recreate #20430
    chart.update({
        xAxis: {
            overscroll: 10 * 1000
        },
        rangeSelector: {
            buttons: [{
                count: 1,
                type: 'minute',
                text: '1M'
            }],
            inputEnabled: false,
            selected: 0
        }
    });

    controller.mouseWheel(200, 100, -100);
    const differentMin = chart.series[0].xAxis.min;

    assert.notEqual(
        differentMin,
        min,
        'Should zoom with overscroll (#20430).'
    );

    TestUtilities.lolexRunAndUninstall(clock);
});

QUnit.test(
    'Mouse wheel drop timers are isolated per chart (#25099)',
    function (assert) {
        const clock = TestUtilities.lolexInstall();
        const container1 = document.getElementById('container');
        const container2 = document.createElement('div');

        [container1, container2].forEach(container => {
            container.style.width = '600px';
            container.style.height = '300px';
        });
        document.body.append(container2);

        const getChart = container => Highcharts.stockChart(container, {
            chart: {
                panning: {
                    enabled: true,
                    type: 'x'
                },
                panKey: 'shift',
                zooming: {
                    mouseWheel: {
                        type: 'x'
                    }
                }
            },
            navigator: {
                enabled: false
            },
            rangeSelector: {
                enabled: false
            },
            scrollbar: {
                enabled: false
            },
            xAxis: {
                min: 14,
                max: 28,
                startOnTick: true,
                endOnTick: true
            },
            series: [{
                // Gaps like weekends make the axis ordinal
                data: Array.from(Array(42), (_, i) => [i, i])
                    .filter(([x]) => x % 7 < 5)
            }]
        });

        const chart1 = getChart(container1);
        const chart2 = getChart(container2);

        let drops1 = 0;
        let drops2 = 0;

        // Count scheduled drops
        chart1.pointer.drop = () => drops1++;
        chart2.pointer.drop = () => drops2++;

        try {
            const wheel = chart => new TestController(chart)
                .mouseWheel(300, 150, {
                    deltaY: -1000,
                    target: chart.container
                });

            wheel(chart1);
            wheel(chart2);

            clock.tick(400);

            assert.strictEqual(
                drops1,
                1,
                'First chart delayed drop should run (#25099)'
            );
            assert.strictEqual(
                drops2,
                1,
                'Second chart delayed drop should run (#25099)'
            );
        } finally {
            chart1.destroy();
            chart2.destroy();
            container1.style.cssText = '';
            container2.remove();
            TestUtilities.lolexUninstall(clock);
        }
    }
);

QUnit.test('Mousewheel panning in x direction', assert => {
    const chart = Highcharts.stockChart('container', {
        chart: {
            panning: true,
            panKey: 'shift'
        },
        xAxis: {
            overscroll: '50%'
        },
        series: [{
            // Gaps like weekends make the axis ordinal
            data: Array.from(Array(42), (_, i) => [
                Date.UTC(2024, 0, i + 1),
                i
            ]).filter((_, i) => i % 7 < 5)
        }]
    });

    const axis = chart.xAxis[0],
        controller = new TestController(chart),
        wheelPan = deltaY => {
            for (let i = 0; i < 50; i++) {
                controller.mouseWheel(200, 100, { deltaY, shiftKey: true });
            }
        };

    axis.setExtremes(Date.UTC(2024, 0, 8), Date.UTC(2024, 0, 22));

    wheelPan(1200);

    assert.strictEqual(
        axis.min,
        axis.dataMin,
        'It should be possible to wheel pan all the way to the left'
    );

    wheelPan(-1200);

    assert.strictEqual(
        axis.max,
        chart.navigator.xAxis.max,
        'It should be possible to wheel pan all the way to the right, ' +
        'including the overscroll'
    );
});
