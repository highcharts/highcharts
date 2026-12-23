QUnit.test(
    'Dashed lines in map and mapline series should keep their gaps (#25780)',
    function (assert) {
        const chart = Highcharts.mapChart('container', {
            series: [{
                type: 'mapline',
                lineWidth: 6,
                data: [{
                    path: [
                        ['M', 10, 10],
                        ['L', 300, 10]
                    ]
                }]
            }, {
                dashStyle: 'Dot',
                borderColor: '#f00',
                borderWidth: 6,
                data: [{
                    path: [
                        ['M', 10, 50],
                        ['H', 300]
                    ]
                }]
            }]
        });

        const getLinecap = seriesIndex =>
            chart.series[seriesIndex].points[0].graphic.element
                .getAttribute('stroke-linecap');
        const getLinejoin = seriesIndex =>
            chart.series[seriesIndex].points[0].graphic.element
                .getAttribute('stroke-linejoin');

        assert.strictEqual(
            getLinecap(0),
            'round',
            'Solid mapline should keep the round stroke-linecap.'
        );
        assert.strictEqual(
            getLinejoin(0),
            'round',
            'Solid mapline should keep the round stroke-linejoin.'
        );

        // Linecaps partially fill the gaps of a dashed line, so they should
        // be switched to butt (#25780)
        chart.series[0].update({
            dashStyle: 'ShortDash'
        });

        assert.strictEqual(
            getLinecap(0),
            'butt',
            'Dashed mapline should replace the round linecap when updated ' +
            '(#25780).'
        );
        assert.strictEqual(
            getLinejoin(0),
            'round',
            'Dashed mapline should keep the round stroke-linejoin (#25780).'
        );
        assert.strictEqual(
            chart.series[0].points[0].graphic.element
                .getAttribute('stroke-dasharray'),
            '9,3',
            'Dashed mapline should be dashed (#25780).'
        );

        assert.strictEqual(
            getLinecap(1),
            'butt',
            'Dashed map border should not get a round stroke-linecap (#25780).'
        );

        // Explicit dashStyle Solid should stay solid
        chart.series[0].update({
            dashStyle: 'Solid'
        });

        assert.strictEqual(
            getLinecap(0),
            'round',
            'Explicitly solid mapline should keep the round linecap (#25780).'
        );
    }
);
