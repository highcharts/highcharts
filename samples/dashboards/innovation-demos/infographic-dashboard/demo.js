const SIZE = 250;

// Chart options shared by all charts, spread into each chart's `chart` options
const sharedChartOptions = {
    width: SIZE,
    height: SIZE,
    style: {
        fontSize: '0.7rem'
    },
    backgroundColor: 'transparent'
};

// Axis options shared by the x and y axes of all charts
const sharedAxisOptions = {
    gridLineWidth: 0,
    lineColor: '#4B4465',
    tickColor: '#4B4465',
    labels: {
        style: {
            color: '#4B4465'
        }
    },
    title: {
        text: null
    }
};

/**
 * Paints a clockwise (conic) gradient over a pie slice. SVG has no conic
 * gradients, so the slice is covered by thin arc segments with colors
 * interpolated between the two stops. Call it from `chart.events.render`.
 *
 * @param {Highcharts.Point} point
 *        The pie slice to paint.
 * @param {string} fromColor
 *        Color at the start of the slice, clockwise.
 * @param {string} toColor
 *        Color at the end of the slice.
 * @param {number} [gap=0]
 *        Gap in pixels between this slice and its neighbours. Together with
 *        the series' `borderRadius`, the slice is clipped to a rounded shape.
 * @param {number} [steps=64]
 *        Number of segments, more gives a smoother gradient.
 */
function drawConicGradient(point, fromColor, toColor, gap = 0, steps = 64) {
    const { series, shapeArgs } = point,
        renderer = series.chart.renderer,
        from = Highcharts.color(fromColor),
        to = Highcharts.color(toColor);

    // Remove segments and clip shape from the previous render
    if (point.conicGradient) {
        point.conicGradient.destroy();
        delete point.conicGradient;
    }
    if (point.conicClip) {
        point.conicClip.destroy();
        delete point.conicClip;
    }

    if (!point.visible || !shapeArgs) {
        return;
    }

    const { x, y, r, innerR, start, end, borderRadius } = shapeArgs,
        step = (end - start) / steps;

    // Not interactive, so hover and tooltip still go to the slice below
    point.conicGradient = renderer.g()
        .attr({ zIndex: 1 })
        .css({ pointerEvents: 'none' })
        .add(series.group);

    if (gap || borderRadius) {
        // Half the gap on each side, measured at the middle of the ring
        const gapAngle = gap / (r + innerR);

        point.conicClip = renderer.arc({
            x,
            y,
            r,
            innerR,
            start: start + gapAngle,
            end: end - gapAngle,
            borderRadius
        });

        // Clip the slice too, so its flat color doesn't show in the gap
        point.conicGradient.clip(point.conicClip);
        point.graphic?.clip(point.conicClip);
    }

    for (let i = 0; i < steps; i++) {
        const segmentStart = start + i * step,
            // Overlap the next segment slightly to hide anti-aliasing seams
            segmentEnd = Math.min(segmentStart + step * 1.5, end);

        renderer
            .arc(x, y, r, innerR, segmentStart, segmentEnd)
            .attr({
                fill: from.tweenTo(to, (i + 0.5) / steps)
            })
            .add(point.conicGradient);
    }
}

Dashboards.board('container', {
    gui: {
        layouts: [{
            id: 'layout-1',
            rows: [{
                cells: [{
                    id: 'chart-column',
                    width: SIZE,
                    height: SIZE
                }, {
                    id: 'chart-pie',
                    width: SIZE,
                    height: SIZE
                }, {
                    id: 'chart-column-2',
                    width: SIZE,
                    height: SIZE
                }]
            }, {
                cells: [{
                    id: 'chart-stacked-area',
                    width: SIZE,
                    height: SIZE
                }, {
                    id: 'chart-bar',
                    width: SIZE,
                    height: SIZE
                }, {
                    id: 'chart-pie-2',
                    width: SIZE,
                    height: SIZE
                }]
            }]
        }]
    },
    components: [{
        type: 'Highcharts',
        renderTo: 'chart-column',
        chartOptions: {
            chart: {
                ...sharedChartOptions,
                type: 'column'
            },
            title: false,
            legend: false,
            credits: false,
            xAxis: sharedAxisOptions,
            yAxis: sharedAxisOptions,
            series: [{
                // Wider bars: less space between points and groups
                pointPadding: 0.08,
                groupPadding: 0.05,
                borderRadius: 16,
                // Vertical gradient, from the top to the bottom of each column
                color: {
                    linearGradient: { x1: 0, y1: 0, x2: 0, y2: 1 },
                    stops: [
                        [0, '#FB5963'],
                        [1, '#F9B333']
                    ]
                },
                data: [20, 10, 30, 50]
            }]
        }
    }, {
        type: 'Highcharts',
        renderTo: 'chart-pie',
        chartOptions: {
            chart: {
                ...sharedChartOptions,
                type: 'pie',
                events: {
                    render() {
                        const points = this.series[0].points;

                        drawConicGradient(points[0], '#F9B333', '#FB5963');
                        drawConicGradient(points[1], '#27E9D5', '#0C8EF2');
                    }
                }
            },
            title: false,
            legend: false,
            credits: false,
            xAxis: sharedAxisOptions,
            yAxis: sharedAxisOptions,
            series: [{
                dataLabels: {
                    enabled: false
                },
                // No border or rounding, so the slices meet without gaps
                borderWidth: 0,
                borderRadius: 0,
                // Hollow center turns the pie into a donut
                innerSize: '60%',
                data: [{
                    y: 70,
                    // Painted over by drawConicGradient, also used by tooltips
                    color: '#F9B333'
                }, {
                    y: 30,
                    color: '#27E9D5'
                }]
            }]
        }
    }, {
        type: 'Highcharts',
        renderTo: 'chart-column-2',
        chartOptions: {
            chart: {
                ...sharedChartOptions,
                type: 'column'
            },
            title: false,
            legend: false,
            credits: false,
            xAxis: sharedAxisOptions,
            yAxis: sharedAxisOptions,
            series: [{
                // Wider bars: less space between points and groups
                pointPadding: 0.08,
                groupPadding: 0.05,
                borderRadius: 16,
                // Vertical gradient, from the top to the bottom of each column
                color: {
                    linearGradient: { x1: 0, y1: 0, x2: 0, y2: 1 },
                    stops: [
                        [0, '#EA48DB'],
                        [1, '#8530E1']
                    ]
                },
                data: [50, 10, 40, 50]
            }]
        }
    }, {
        type: 'Highcharts',
        renderTo: 'chart-stacked-area',
        chartOptions: {
            chart: {
                ...sharedChartOptions,
                type: 'areaspline'
            },
            plotOptions: {
                areaspline: {
                    stacking: 'normal',
                    // Default is 0.75
                    fillOpacity: 1,
                    marker: {
                        enabled: false
                    }
                }
            },
            title: false,
            legend: false,
            credits: false,
            xAxis: sharedAxisOptions,
            yAxis: sharedAxisOptions,
            series: [{
                // Line color, the fill below gets the gradient
                color: '#524B9A',
                // Vertical gradient, from the top to the bottom of the area
                fillColor: {
                    linearGradient: { x1: 0, y1: 0, x2: 0, y2: 1 },
                    stops: [
                        [0, '#373173'],
                        [1, '#373572']
                    ]
                },
                data: [20, 10, 30, 50]
            }, {
                // Line color, the fill below gets the gradient
                color: '#D85BCB',
                // Vertical gradient, from the top to the bottom of the area
                fillColor: {
                    linearGradient: { x1: 0, y1: 0, x2: 0, y2: 1 },
                    stops: [
                        [0, '#BD3DB4'],
                        [1, '#7B207C']
                    ]
                },
                data: [15, 20, 10, 25]
            }, {
                // Line color, the fill below gets the gradient
                color: '#56A8EA',
                // Vertical gradient, from the top to the bottom of the area
                fillColor: {
                    linearGradient: { x1: 0, y1: 0, x2: 0, y2: 1 },
                    stops: [
                        [0, '#193DC6'],
                        [1, '#110E53']
                    ]
                },
                data: [10, 15, 20, 15]
            }]
        }
    }, {
        type: 'Highcharts',
        renderTo: 'chart-bar',
        chartOptions: {
            chart: {
                ...sharedChartOptions,
                type: 'bar'
            },
            title: false,
            legend: false,
            credits: false,
            xAxis: sharedAxisOptions,
            yAxis: sharedAxisOptions,
            series: [{
                // Wider bars: less space between points and groups
                pointPadding: 0.08,
                groupPadding: 0.05,
                borderRadius: 16,
                // Vertical gradient, from the top to the bottom of each column
                color: {
                    linearGradient: { x1: 0, y1: 0, x2: 0, y2: 1 },
                    stops: [
                        [0, '#23DAD3'],
                        [1, '#057CFF']
                    ]
                },
                data: [20, 10, 30, 50]
            }]
        }
    }, {
        type: 'Highcharts',
        renderTo: 'chart-pie-2',
        chartOptions: {
            chart: {
                ...sharedChartOptions,
                type: 'pie',
                events: {
                    render() {
                        const points = this.series[0].points;

                        drawConicGradient(points[0], '#F9B333', '#FB5963', 6);
                        drawConicGradient(points[1], '#27E9D5', '#0C8EF2', 6);
                        drawConicGradient(points[2], '#EA48DB', '#8530E1', 6);
                    }
                }
            },
            title: false,
            legend: false,
            credits: false,
            xAxis: sharedAxisOptions,
            yAxis: sharedAxisOptions,
            series: [{
                dataLabels: {
                    enabled: false
                },
                // Gaps are cut out by drawConicGradient, not by a border
                borderWidth: 0,
                // Rounded slice corners, also applied by drawConicGradient
                borderRadius: 4,
                // Hollow center turns the pie into a donut
                innerSize: '80%',
                data: [{
                    y: 60,
                    // Painted over by drawConicGradient, also used by tooltips
                    color: '#F9B333'
                }, {
                    y: 30,
                    color: '#27E9D5'
                }, {
                    y: 20,
                    // Painted over by drawConicGradient, also used by tooltips
                    color: '#EA48DB'
                }]
            }]
        }
    }]
});
