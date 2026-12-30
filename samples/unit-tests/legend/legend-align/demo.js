QUnit.test('Legend vertical align top with no title', function (assert) {
    var chart = Highcharts.chart('container', {
        chart: {
            height: 300
        },
        title: null,
        legend: {
            verticalAlign: 'top'
        },
        series: [
            {
                data: [1, 3, 2, 4]
            }
        ]
    });

    assert.ok(chart.legend.group.translateY < 100, 'Legend is aligned top');
});

// Highcharts 4.0.4, Issue #3499
// Legend is drawn on the wrong side of the chart when placed in corners
QUnit.test('Legend should be drawn below chart (#3499)', function (assert) {
    var chart = Highcharts.chart('container', {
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
            visible: false
        },
        legend: {
            layout: 'horizontal',
            align: 'left',
            verticalAlign: 'bottom'
        },
        series: [
            {
                name: 'Tokyo',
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
                ]
            }
        ]
    });

    var legendXCoordinate = chart.legend.group.alignAttr.translateX + 5,
        xAxisLineXCoordinate = chart.xAxis[0].axisLine.element.getBBox().x;

    assert.ok(
        xAxisLineXCoordinate < legendXCoordinate,
        'The legend is drawn on the wrong side of the chart'
    );
});

QUnit.test('Legend aligned to the plot box', function (assert) {
    const chart = Highcharts.chart('container', {
            chart: {
                width: 600,
                height: 400
            },
            title: {
                text: 'Title'
            },
            subtitle: {
                text: 'Subtitle'
            },
            legend: {
                align: 'right',
                verticalAlign: 'top',
                layout: 'vertical'
            },
            series: [{
                data: [1, 3, 2, 4],
                showCheckbox: true
            }, {
                data: [2, 4, 1, 3]
            }]
        }),
        legend = chart.legend,
        // The checkbox is HTML, so it is not moved with the legend group
        getCheckboxOffset = () => parseFloat(
            chart.series[0].checkbox.style.top
        ) - legend.group.translateY;

    assert.ok(
        legend.group.translateY < chart.plotTop,
        'By default, a vertical legend is aligned to the spacing box'
    );

    const checkboxOffset = getCheckboxOffset();

    legend.update({ relativeTo: 'plotBox' });

    assert.strictEqual(
        legend.group.translateY,
        chart.plotTop,
        'A vertical legend is aligned to the top of the plot area (#25611)'
    );

    assert.strictEqual(
        getCheckboxOffset(),
        checkboxOffset,
        'The checkbox is moved with the legend'
    );

    chart.setTitle({ text: 'A title<br>on two lines' });

    assert.strictEqual(
        legend.group.translateY,
        chart.plotTop,
        'The legend follows the plot area when the title grows'
    );

    assert.strictEqual(
        getCheckboxOffset(),
        checkboxOffset,
        'The checkbox follows the legend when the title grows'
    );

    legend.update({ verticalAlign: 'middle' });

    assert.close(
        legend.group.translateY + legend.legendHeight / 2,
        chart.plotTop + chart.plotHeight / 2,
        1,
        'A middle aligned legend is centered on the plot area'
    );

    legend.update({
        align: 'center',
        verticalAlign: 'bottom',
        layout: 'horizontal'
    });

    const translateY = legend.group.translateY;

    assert.close(
        legend.group.translateX + legend.legendWidth / 2,
        chart.plotLeft + chart.plotWidth / 2,
        1,
        'A horizontal legend is centered below the plot area'
    );

    legend.update({ relativeTo: 'spacingBox' });

    assert.strictEqual(
        legend.group.translateY,
        translateY,
        'A horizontal legend is aligned vertically to the spacing box'
    );

    legend.update({
        align: 'right',
        verticalAlign: 'top',
        floating: true,
        relativeTo: 'plotBox'
    });

    assert.close(
        legend.group.translateX + legend.legendWidth,
        chart.plotLeft + chart.plotWidth,
        1,
        'A floating legend is aligned to the right of the plot area'
    );

    assert.strictEqual(
        legend.group.translateY,
        chart.plotTop,
        'A floating legend is aligned to the top of the plot area'
    );

    for (let i = 0; i < 30; i++) {
        chart.addSeries({ name: 'Long series name ' + i, data: [i] }, false);
    }
    legend.update({ floating: false, layout: 'horizontal' });

    assert.ok(
        legend.group.translateX + legend.legendWidth <= chart.chartWidth,
        'A legend wider than the plot area stays inside the chart'
    );

    legend.update({ layout: 'vertical' });

    assert.ok(
        legend.group.translateY + legend.legendHeight <= chart.chartHeight,
        'A legend taller than the plot area stays inside the chart'
    );

    assert.strictEqual(
        legend.group.translateY,
        chart.spacingBox.y,
        'A legend taller than the plot area is aligned to the spacing box'
    );
});
