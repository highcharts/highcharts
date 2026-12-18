// Three London Underground lines, station by station:
// [x (km east of Charing Cross), y (platform depth in metres relative to
// the street, negative is below), z (km north of Charing Cross), name]
const lines = [
    {
        name: 'Northern',
        // Black on Tube maps, so use the theme's text colour
        color: 'var(--highcharts-neutral-color-100, #000000)',
        data: [
            [-10.2, -4.4, 11.75, 'Edgware'],
            [-9.45, -4, 10.56, 'Burnt Oak'],
            [-8.49, -5, 9.75, 'Colindale'],
            [-6.87, -2.5, 8.43, 'Hendon Central'],
            [-6.01, 3.9, 7.7, 'Brent Cross'],
            [-4.59, 3.1, 7.16, 'Golders Green'],
            [-3.51, -58.5, 5.43, 'Hampstead'],
            [-2.56, -35.6, 4.74, 'Belsize Park'],
            [-1.78, -13.4, 4.06, 'Chalk Farm'],
            [-1.06, -16.7, 3.54, 'Camden Town'],
            [-0.74, -15.3, 2.98, 'Mornington Crescent'],
            [-0.44, -29, 2.34, 'Euston'],
            [-0.71, -25.3, 1.89, 'Warren Street'],
            [-0.45, -28.9, 1.45, 'Goodge Street'],
            [-0.18, -30.7, 0.95, 'Tottenham Court Road'],
            [-0.05, -26.5, 0.5, 'Leicester Square'],
            [0.12, -20.4, 0.16, 'Charing Cross'],
            [0.39, -16.3, -0.02, 'Embankment'],
            [0.92, -21.2, -0.43, 'Waterloo'],
            [1.53, -17.2, -2.06, 'Kennington'],
            [1.06, -15.7, -2.83, 'Oval'],
            [0.36, -13.7, -3.9, 'Stockwell'],
            [-0.1, -14.3, -4.58, 'Clapham North'],
            [-0.64, -20.2, -5, 'Clapham Common'],
            [-1.36, -17.9, -6.01, 'Clapham South'],
            [-1.72, -13.4, -7.03, 'Balham'],
            [-2.17, -16.4, -7.9, 'Tooting Bec'],
            [-2.79, -12.8, -8.78, 'Tooting Broadway'],
            [-3.46, -13.1, -9.82, 'Colliers Wood'],
            [-4.47, -12.7, -10.18, 'South Wimbledon'],
            [-4.65, -4.4, -11.61, 'Morden']
        ]
    },
    {
        name: 'Victoria',
        color: '#0098D4',
        data: [
            [7.47, -17.2, 8.35, 'Walthamstow Central'],
            [6, -15.5, 8.79, 'Blackhorse Road station'],
            [4.66, -19.2, 8.94, 'Tottenham Hale'],
            [3.81, -18, 8.41, 'Seven Sisters'],
            [1.47, -8.5, 6.38, 'Finsbury Park'],
            [1.66, -16.2, 4.43, 'Highbury & Islington'],
            [0.43, -17.1, 2.61, 'King\'s Cross St Pancras'],
            [-0.31, -32.5, 2.34, 'Euston'],
            [-0.76, -30.9, 1.89, 'Warren Street'],
            [-1, -22.9, 0.91, 'Oxford Circus'],
            [-1.02, -23.1, -0.08, 'Green Park'],
            [-1.04, -19.4, -1.13, 'Victoria'],
            [-0.58, -21.1, -2.02, 'Pimlico'],
            [0.16, -17.7, -2.35, 'Vauxhall'],
            [0.32, -13.7, -3.92, 'Stockwell'],
            [0.9, -19.2, -4.96, 'Brixton']
        ]
    },
    {
        name: 'Jubilee',
        color: '#A0A5A9',
        data: [
            [-12.12, -8.2, 12.34, 'Stanmore'],
            [-11.59, 5.1, 11.21, 'Canons Park'],
            [-10.97, 3.2, 9.59, 'Queensbury'],
            [-10.45, -4.7, 8.52, 'Kingsbury'],
            [-10.59, -4.3, 6.25, 'Wembley Park'],
            [-8.57, -5.8, 5.2, 'Neasden'],
            [-7.77, 2.4, 4.94, 'Dollis Hill'],
            [-6.54, -5.7, 4.63, 'Willesden Green'],
            [-5.34, 7.2, 4.37, 'Kilburn'],
            [-4.34, -5.5, 4.35, 'West Hampstead'],
            [-3.67, -3.3, 4.41, 'Finchley Road'],
            [-3.28, -16.9, 4, 'Swiss Cottage'],
            [-3.23, -17.6, 3.1, 'St. John\'s Wood'],
            [-2.09, -21.2, 1.79, 'Baker Street'],
            [-1.53, -31, 0.9, 'Bond Street'],
            [-0.94, -31, -0.14, 'Green Park'],
            [0.08, -26.7, -0.72, 'Westminster'],
            [1.06, -30, -0.44, 'Waterloo'],
            [1.52, -24.5, -0.36, 'Southwark'],
            [2.76, -27.2, -0.27, 'London Bridge'],
            [4.41, -14.5, -1.08, 'Bermondsey'],
            [5.37, -18.3, -1.06, 'Canada Water'],
            [7.58, -18.6, -0.45, 'Canary Wharf'],
            [9.19, -15.5, -0.74, 'North Greenwich'],
            [9.45, -2, 0.7, 'Canning Town'],
            [9.16, 0.2, 2.21, 'West Ham'],
            [8.62, 0, 3.7, 'Stratford']
        ]
    }
];

// Axis labels as distances from Charing Cross, such as "5 km W"
const km = (negative: string, positive: string) => function (
    this: Highcharts.AxisLabelsFormatterContextObject
): string {
    const value = this.value as number;
    return value ?
        Math.abs(value) + ' km ' + (value < 0 ? negative : positive) :
        '0';
};

const chart = Highcharts.chart('container', {
    chart: {
        type: 'spline3d',
        margin: [80, 60, 90, 90],
        options3d: {
            enabled: true,
            alpha: 8,
            beta: -25,
            depth: 400,
            viewDistance: 10,
            frame: {
                bottom: { size: 1, color: 'rgba(0,0,0,0.02)' },
                back: { size: 1, color: 'rgba(0,0,0,0.04)' },
                side: { size: 1, color: 'rgba(0,0,0,0.06)' }
            }
        }
    },
    title: {
        text: 'How deep do London\'s Tube lines run?'
    },
    subtitle: {
        text: 'Click and drag the plot area to rotate in space'
    },
    credits: {
        text: 'Source: Transport for London, FOI-0493-2223',
        href: 'https://tfl.gov.uk/corporate/transparency/freedom-of-information/foi-request-detail?referenceId=FOI-0493-2223'
    },
    xAxis: {
        min: -15,
        max: 15,
        tickInterval: 10,
        title: {
            text: null
        },
        labels: {
            formatter: km('W', 'E')
        }
    },
    yAxis: {
        min: -60,
        max: 10,
        tickInterval: 10,
        title: {
            text: 'Platform depth (m)'
        },
        plotLines: [{
            value: 0,
            width: 2,
            color: '#999999',
            label: {
                text: 'Street level',
                align: 'right',
                x: -10
            }
        }]
    },
    zAxis: {
        min: -15,
        max: 15,
        tickInterval: 10,
        title: {
            text: null
        },
        labels: {
            formatter: km('S', 'N')
        },
        showFirstLabel: false
    },
    tooltip: {
        headerFormat: '<b>{series.name} line</b><br/>',
        pointFormat: '{point.name}: {point.y} m'
    },
    plotOptions: {
        series: {
            keys: ['x', 'y', 'z', 'name'],
            lineWidth: 3,
            marker: {
                enabled: true,
                radius: 3,
                symbol: 'circle'
            }
        }
    },
    series: lines,
    responsive: {
        rules: [{
            condition: {
                maxWidth: 500
            },
            // Smaller margins and depth, so the lines use the width of a
            // phone screen
            chartOptions: {
                chart: {
                    margin: [70, 10, 70, 45],
                    options3d: {
                        depth: 220
                    }
                },
                yAxis: {
                    title: {
                        text: null
                    },
                    // The unit goes on the labels instead of the title
                    labels: {
                        format: '{value} m',
                        style: {
                            textOverflow: 'none',
                            whiteSpace: 'nowrap'
                        }
                    },
                    plotLines: [{
                        label: {
                            text: 'Street'
                        }
                    }]
                },
                plotOptions: {
                    series: {
                        lineWidth: 2,
                        marker: {
                            radius: 2
                        }
                    }
                }
            }
        }]
    }
});

// Rotate the chart by dragging
(({ addEvent }) => {
    function dragStart(eStart: Highcharts.PointerEventObject) {
        eStart = chart.pointer.normalize(eStart);

        const posX = eStart.chartX,
            posY = eStart.chartY,
            alpha = chart.options.chart.options3d.alpha,
            beta = chart.options.chart.options3d.beta,
            sensitivity = 5, // Lower is more sensitive
            handlers: Array<Function> = [];

        function drag(e: Highcharts.PointerEventObject) {
            e = chart.pointer.normalize(e);

            chart.update({
                chart: {
                    options3d: {
                        alpha: alpha + (e.chartY - posY) / sensitivity,
                        beta: beta + (posX - e.chartX) / sensitivity
                    }
                }
            }, undefined, undefined, false);
        }

        function unbindAll() {
            handlers.forEach(unbind => unbind());
            handlers.length = 0;
        }

        handlers.push(addEvent(document, 'mousemove', drag));
        handlers.push(addEvent(document, 'touchmove', drag));
        handlers.push(addEvent(document, 'mouseup', unbindAll));
        handlers.push(addEvent(document, 'touchend', unbindAll));
    }
    addEvent(chart.container, 'mousedown', dragStart);
    addEvent(chart.container, 'touchstart', dragStart);
})(Highcharts);
