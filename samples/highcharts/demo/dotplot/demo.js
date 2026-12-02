// The dots of a point share one color, so the gradient is applied per dot
// after rendering. Each column is shaded from the color nearest zero to the
// color at its far end, relative to its own height.
const gradients = {
    up: ['#f0c419', '#157f3d'],
    down: ['#f0c419', '#c0392b']
};

function shadeDots(chart) {
    for (const series of chart.series) {
        for (const point of series.points) {
            const graphics = point.graphics || [],
                last = Math.max(graphics.length - 1, 1),
                [from, to] = point.negative ? gradients.down : gradients.up;

            graphics.forEach((graphic, index) => {
                graphic?.attr({
                    fill: Highcharts.color(from).tweenTo(
                        Highcharts.color(to),
                        index / last
                    )
                });
            });
        }
    }
}

Highcharts.chart('container', {

    chart: {
        type: 'dotplot',
        events: {
            render() {
                shadeDots(this);
            }
        }
    },

    title: {
        text: 'Hires and departures'
    },

    subtitle: {
        text: 'Every dot is one person'
    },

    xAxis: {
        categories: [
            'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
            'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
            'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
            'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
        ],
        tickInterval: 3
    },

    yAxis: {
        min: -20,
        max: 20,
        tickInterval: 5,
        title: {
            text: 'People'
        }
    },

    legend: {
        enabled: false
    },

    tooltip: {
        pointFormatter: function () {
            return this.series.name + ': <b>' + Math.abs(this.y) +
                '</b><br>';
        }
    },

    plotOptions: {
        dotplot: {
            itemPadding: 0,
            // One dot per row keeps the columns readable as a count. On a
            // very wide screen two would otherwise fit
            slotsPerBar: 1
        },
        series: {
            stacking: 'normal'
        }
    },

    series: [{
        name: 'Hires',
        data: [
            9, 12, 7, 14, 11, 16, 8, 13, 18, 10, 6, 15,
            11, 9, 17, 12, 14, 8, 13, 16, 10, 7, 12, 15
        ]
    }, {
        name: 'Departures',
        data: [
            -5, -8, -3, -11, -6, -9, -4, -12, -7, -5, -10, -8,
            -6, -13, -4, -9, -7, -11, -5, -8, -14, -6, -9, -7
        ]
    }]

});
