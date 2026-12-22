QUnit.test(
    'Title alignment',
    assert => {
        const chart = Highcharts.chart('container', {
            chart: {
                width: 600,
                height: 300
            },
            title: {
                text: 'The quick brown fox jumps over the lazy dog'
            },
            subtitle: {
                text: 'The subtitle'
            },
            series: [
                {
                    data: [50, 10]
                }
            ]
        });

        assert.strictEqual(
            chart.title.scaleX,
            1,
            'The title should initially be scaled to 1'
        );

        assert.strictEqual(
            chart.title.alignOptions.align,
            'center',
            'The title should initially be centered'
        );

        assert.strictEqual(
            chart.subtitle.alignOptions.align,
            'center',
            'The subtitle should initially be centered'
        );

        chart.update({
            subtitle: {
                align: 'right'
            }
        });

        assert.strictEqual(
            chart.subtitle.alignOptions.align,
            'right',
            'The subtitle should be right-aligned after explicit update'
        );

        chart.update({
            subtitle: {
                align: void 0
            }
        });

        assert.strictEqual(
            chart.subtitle.alignOptions.align,
            'center',
            'The subtitle should be centered after resetting alignment (#24323)'
        );

        chart.setSize(400);

        assert.ok(
            chart.title.scaleX < 1,
            'Limited space, the title should be scaled down'
        );

        assert.strictEqual(
            chart.title.alignOptions.align,
            'center',
            'Limited space, the title should be centered'
        );

        assert.strictEqual(
            chart.subtitle.alignOptions.align,
            'center',
            'Limited space, the subtitle should be centered'
        );

        chart.setSize(300);

        assert.strictEqual(
            chart.title.scaleX,
            chart.options.title.minScale,
            'Minimum scale reached, the title should be scaled down ' +
            'to `minScale`'
        );

        assert.strictEqual(
            chart.title.alignOptions.align,
            'left',
            'Minimum scale reached, the title should be left-aligned'
        );

        assert.strictEqual(
            chart.subtitle.alignOptions.align,
            'left',
            'Minimum scale reached, the subtitle should be left-aligned'
        );

        chart.update({
            title: {
                align: 'center'
            },
            subtitle: {
                align: 'center'
            }
        });

        assert.strictEqual(
            chart.title.alignOptions.align,
            'center',
            'Explicit title align, the title should be centered'
        );

        assert.strictEqual(
            chart.subtitle.alignOptions.align,
            'center',
            'Explicit subtitle align, the subtitle should be centered'
        );

        chart.update({
            title: {
                minScale: 1
            }
        });

        assert.strictEqual(
            chart.title.scaleX,
            1,
            'Explicit minScale should be respected'
        );
    }
);

QUnit.test(
    'Wrapped title scaled to minScale with explicit align (#25797)',
    function (assert) {
        const chart = Highcharts.chart('container', {
                chart: {
                    width: 320
                },
                exporting: {
                    enabled: false
                },
                title: {
                    text: 'Production, consumption and trade surplus of ' +
                        'electrical power',
                    align: 'right'
                },
                series: [{
                    type: 'area',
                    data: [37.8, 29.3, 30.8, 36.8]
                }]
            }),
            getBox = () => {
                const box = chart.title.element.getBoundingClientRect(),
                    container = chart.container.getBoundingClientRect();
                return {
                    left: box.left - container.left,
                    right: box.right - container.left
                };
            };

        assert.strictEqual(
            chart.title.scaleX,
            chart.options.title.minScale,
            'The title should be scaled down to `minScale`'
        );

        assert.close(
            getBox().right,
            chart.chartWidth - chart.spacing[1],
            2,
            'Right-aligned title should end at the right spacing'
        );

        chart.update({ title: { align: 'center' } });

        const box = getBox();
        assert.close(
            (box.left + box.right) / 2,
            chart.chartWidth / 2,
            2,
            'Centered title should be centered in the chart'
        );
    }
);
