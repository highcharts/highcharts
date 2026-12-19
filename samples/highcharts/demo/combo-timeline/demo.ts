/**
 * Highcharts and Highsoft timeline.
 */

function onChartLoad(this: Highcharts.Chart): void {
    const centerX = 100,
        centerY = 170,
        scale = 0.8,
        path: Highcharts.SVGPathArray = [],
        badgeColor = Highcharts.color(Highcharts.getOptions().colors[0])
            .brighten(-0.2)
            .get();

    let spike, angle, radius, left, right;

    // Scale the entire anniversary badge around its center.
    const badgeGroup = this.renderer
        .g('anniversary-badge')
        .attr({
            zIndex: 6,
            scaleX: scale,
            scaleY: scale,
            translateX: centerX * (1 - scale),
            translateY: centerY * (1 - scale)
        })
        .add();

    // Draw the spiked disc
    for (angle = 0; angle < 2 * Math.PI; angle += Math.PI / 24) {
        radius = spike ? 80 : 70;
        const x = centerX + radius * Math.cos(angle);
        const y = centerY + radius * Math.sin(angle);
        const segment: Highcharts.SVGPathArray[number] = path.length === 0 ?
            ['M', x, y] :
            ['L', x, y];
        path.push(segment);
        spike = !spike;
    }

    path.push(['Z']);

    this.renderer
        .path(path)
        .attr({
            fill: badgeColor,
            zIndex: 6
        })
        .add(badgeGroup);

    // Find time difference in years
    let diff = (new Date().getTime() - new Date(2009, 10, 27).getTime()) / 1000;
    diff /= 60 * 60 * 24;

    const yearsSince = Math.abs(Math.round(diff / 365.25));

    // Anniversary number
    const bigNumber = this.renderer
        .text(String(yearsSince))
        .attr({
            zIndex: 6
        })
        .css({
            color: 'white',
            fontSize: '100px',
            fontStyle: 'italic',
            fontFamily: '"Brush Script MT", sans-serif'
        })
        .add(badgeGroup);

    bigNumber.attr({
        x: centerX - bigNumber.getBBox().width / 2,
        y: centerY + 14
    });

    // Draw the label
    const label = this.renderer
        .text('years and counting')
        .attr({
            zIndex: 6
        })
        .css({
            color: '#FFFFFF',
            fontSize: '12px'
        })
        .add(badgeGroup);

    left = centerX - label.getBBox().width / 2;
    right = centerX + label.getBBox().width / 2;

    label.attr({
        x: left,
        y: centerY + 44
    });

    // The band
    left = centerX - 90;
    right = centerX + 90;

    this.renderer
        .path([
            ['M', left, centerY + 30],
            ['L', right, centerY + 30],
            ['L', right, centerY + 50],
            ['L', left, centerY + 50],
            ['Z'],
            ['M', left, centerY + 40],
            ['L', left - 20, centerY + 40],
            ['L', left - 10, centerY + 50],
            ['L', left - 20, centerY + 60],
            ['L', left + 10, centerY + 60],
            ['L', left, centerY + 50],
            ['L', left + 10, centerY + 60],
            ['L', left + 10, centerY + 50],
            ['L', left, centerY + 50],
            ['Z'],
            ['M', right, centerY + 40],
            ['L', right + 20, centerY + 40],
            ['L', right + 10, centerY + 50],
            ['L', right + 20, centerY + 60],
            ['L', right - 10, centerY + 60],
            ['L', right, centerY + 50],
            ['L', right - 10, centerY + 60],
            ['L', right - 10, centerY + 50],
            ['L', right, centerY + 50],
            ['Z']
        ])
        .attr({
            fill: badgeColor,
            stroke: '#FFFFFF',
            'stroke-width': 1,
            zIndex: 5
        })
        .add(badgeGroup);

    // Years
    const years = this.renderer
        .text('2009-' + new Date().getFullYear())
        .attr({
            zIndex: 6
        })
        .css({
            color: '#FFFFFF',
            fontStyle: 'italic',
            fontSize: '10px'
        })
        .add(badgeGroup);

    years.attr({
        x: centerX - years.getBBox().width / 2,
        y: centerY + 62
    });
}

const employees: Highcharts.PointOptionsObject[] = [
    { x: '2009-11-01', y: 1 },
    { x: '2010-11-20', y: 2 },
    { x: '2011-04-01', y: 3 },
    { x: '2011-08-01', y: 4 },
    { x: '2011-08-05', y: 5 },
    { x: '2012-06-01', y: 6 },
    { x: '2012-09-10', y: 5 },
    { x: '2012-09-15', y: 6 },
    { x: '2013-08-01', y: 7 },
    { x: '2013-08-20', y: 8 },
    { x: '2013-10-01', y: 9 },
    { x: '2014-08-08', y: 10 },
    { x: '2014-11-01', y: 11 },
    { x: '2015-02-01', y: 12 },
    { x: '2015-05-01', y: 13 },
    { x: '2015-08-01', y: 15 },
    { x: '2016-01-01', y: 16 },
    { x: '2016-02-01', y: 18 },
    { x: '2016-05-01', y: 17 },
    { x: '2016-07-01', y: 16 },
    { x: '2016-08-01', y: 19 },
    { x: '2016-09-01', y: 20 },
    { x: '2017-01-01', y: 21 },
    { x: '2017-03-01', y: 20 },
    { x: '2017-08-01', y: 19 },
    { x: '2017-09-01', y: 21 },
    { x: '2017-11-01', y: 20 },
    { x: '2018-01-01', y: 23 },
    { x: '2018-08-01', y: 26 },
    { x: '2019-02-01', y: 27 },
    { x: '2019-03-01', y: 28 },
    { x: '2019-06-01', y: 29 },
    { x: '2019-08-01', y: 31 },
    { x: '2020-01-01', y: 29 },
    { x: '2020-02-01', y: 28 },
    { x: '2020-06-01', y: 27 },
    { x: '2020-07-01', y: 26 },
    { x: '2020-09-01', y: 28 },
    { x: '2020-10-01', y: 29 },
    { x: '2020-11-01', y: 30 },
    { x: '2021-01-01', y: 31 },
    { x: '2021-02-01', y: 32 },
    { x: '2021-03-01', y: 33 },
    { x: '2021-04-01', y: 34 },
    { x: '2021-06-01', y: 33 },
    { x: '2021-07-01', y: 34 },
    { x: '2021-09-01', y: 33 },
    { x: '2021-10-01', y: 32 },
    { x: '2021-11-01', y: 33 },
    { x: '2021-12-01', y: 34 },
    { x: '2022-02-01', y: 35 },
    { x: '2022-03-01', y: 34 },
    { x: '2022-05-01', y: 36 },
    { x: '2022-06-01', y: 37 },
    { x: '2022-07-01', y: 36 },
    { x: '2022-08-01', y: 39 },
    { x: '2022-09-01', y: 38 },
    { x: '2022-11-01', y: 39 },
    { x: '2022-12-01', y: 39 },
    { x: '2023-01-01', y: 39 },
    { x: '2023-02-01', y: 39 },
    { x: '2023-03-01', y: 40 },
    { x: '2023-04-01', y: 41 },
    { x: '2023-05-01', y: 41 },
    { x: '2023-06-01', y: 40 },
    { x: '2023-07-01', y: 38 },
    { x: '2023-08-01', y: 39 },
    { x: '2023-09-01', y: 40 },
    { x: '2023-10-01', y: 42 },
    { x: '2023-11-01', y: 42 },
    { x: '2023-12-01', y: 41 },
    { x: '2024-01-01', y: 43 },
    { x: '2024-02-01', y: 44 },
    { x: '2024-03-01', y: 44 },
    { x: '2024-04-01', y: 45 },
    { x: '2024-05-01', y: 47 },
    { x: '2024-06-01', y: 46 },
    { x: '2024-07-01', y: 46 },
    { x: '2024-08-01', y: 48 },
    { x: '2024-09-01', y: 49 },
    { x: '2024-10-01', y: 49 },
    { x: '2024-11-01', y: 50 },
    { x: '2024-12-01', y: 49 },
    { x: '2025-01-01', y: 51 },
    { x: '2025-02-01', y: 52 },
    { x: '2025-03-01', y: 52 },
    { x: '2025-04-01', y: 53 },
    { x: '2025-05-01', y: 54 },
    { x: '2025-06-01', y: 53 },
    { x: '2025-07-01', y: 52 },
    { x: '2025-08-01', y: 54 },
    { x: '2025-09-01', y: 55 },
    { x: '2025-10-01', y: 55 },
    { x: '2025-11-01', y: 56 },
    { x: '2025-12-01', y: 55 },
    { x: '2026-01-01', y: 56 },
    { x: '2026-02-01', y: 57 },
    { x: '2026-03-01', y: 57 },
    { x: '2026-04-01', y: 58 },
    { x: '2026-05-01', y: 59 },
    { x: '2026-06-01', y: 58 },
    { x: '2026-07-01', y: 57 },
    { x: '2026-08-01', y: 59 },
    { x: '2026-09-01', y: 61 },
    { x: '2026-10-01', y: 60 },
    { x: '2026-11-01', y: 60 }
];

// Office locations
// Active offices automatically extend to the current date.
const today = Date.now();

const offices = [{
    name: 'Torstein’s basement',
    x: '2009-11-27',
    x2: '2010-12-01',
    y: 0
}, {
    name: 'Tomtebu',
    x: '2010-12-01',
    x2: '2013-10-01',
    y: 1
}, {
    name: 'VikØrsta',
    x: '2013-10-01',
    x2: '2016-03-01',
    y: 2
}, {
    name: 'Blix Hotel, Vik',
    x: '2016-03-10',
    x2: today,
    y: 0
}, {
    name: 'MCB, Bergen',
    x: '2020-01-01',
    x2: today,
    y: 1
}, {
    name: 'Rockethouse, Sogndal',
    x: '2023-10-05',
    x2: today,
    y: 2
}];

const options: Highcharts.Options = {
    chart: {
        events: {
            load: onChartLoad
        },
        scrollablePlotArea: {
            minWidth: 700,
            scrollPositionX: 1
        }
    },

    xAxis: {
        type: 'datetime',
        minTickInterval: 365 * 24 * 36e5,
        labels: {
            align: 'left'
        }
    },

    title: {
        text: 'Highcharts and Highsoft timeline'
    },

    caption: {
        text:
            'An advanced demo showing a combination of various Highcharts ' +
            'features, including flags and X-range series. The chart shows ' +
            'how Highcharts and Highsoft have evolved over time, with number ' +
            'of employees, revenue, office locations, and various events of ' +
            'interest.'
    },

    credits: {
        enabled: false
    },

    tooltip: {
        style: {
            width: '250px'
        }
    },

    yAxis: [{
        max: 100,
        labels: {
            enabled: false
        },
        title: {
            text: ''
        },
        gridLineColor: 'rgba(0, 0, 0, 0.07)'
    }, {
        allowDecimals: false,
        labels: {
            style: {
                color: Highcharts.getOptions().colors[1]
            }
        },
        title: {
            text: 'Employees',
            style: {
                color: Highcharts.getOptions().colors[1]
            }
        },
        opposite: true,
        gridLineWidth: 0
    }, {
        // Office timeline overlay at the top
        id: 'offices',
        top: '0%',
        height: '25%',
        categories: offices.map(office => office.name),
        reversed: true,
        visible: false,
        offset: 0,
        startOnTick: false,
        endOnTick: false
    }],

    plotOptions: {
        area: {
            fillOpacity: 0.5
        },
        series: {
            marker: {
                enabled: false,
                symbol: 'circle',
                radius: 2
            }
        },
        flags: {
            tooltip: {
                xDateFormat: '%B %e, %Y'
            },
            accessibility: {
                point: {
                    valueDescriptionFormat:
                        '{xDescription}. {point.title}: {point.text}.'
                }
            },
            opacity: 0.8
        }
    },

    series: [{
        name: 'Revenue',
        id: 'revenue',
        type: 'area',
        data: [
            ['2009-12-01', 10],
            ['2010-01-01', 9],
            ['2010-02-01', 8],
            ['2010-03-01', 9],
            ['2010-04-01', 8],
            ['2010-05-01', 8],
            ['2010-06-01', 8],
            ['2010-07-01', 9],
            ['2010-08-01', 10],
            ['2010-09-01', 10],
            ['2010-10-01', 12],
            ['2010-11-01', 10],
            ['2010-12-01', 11],
            ['2011-01-01', 10],
            ['2011-02-01', 9],
            ['2011-03-01', 11],
            ['2011-04-01', 9],
            ['2011-05-01', 9],
            ['2011-06-01', 10],
            ['2011-07-01', 9],
            ['2011-08-01', 9],
            ['2011-09-01', 11],
            ['2011-10-01', 13],
            ['2011-11-01', 11],
            ['2011-12-01', 13],
            ['2012-01-01', 11],
            ['2012-02-01', 9],
            ['2012-03-01', 15],
            ['2012-04-01', 12],
            ['2012-05-01', 12],
            ['2012-06-01', 14],
            ['2012-07-01', 12],
            ['2012-08-01', 13],
            ['2012-09-01', 15],
            ['2012-10-01', 18],
            ['2012-11-01', 15],
            ['2012-12-01', 17],
            ['2013-01-01', 16],
            ['2013-02-01', 12],
            ['2013-03-01', 14],
            ['2013-04-01', 18],
            ['2013-05-01', 18],
            ['2013-06-01', 19],
            ['2013-07-01', 21],
            ['2013-08-01', 23],
            ['2013-09-01', 21],
            ['2013-10-01', 23],
            ['2013-11-01', 23],
            ['2013-12-01', 21],
            ['2014-01-01', 20],
            ['2014-02-01', 18],
            ['2014-03-01', 18],
            ['2014-04-01', 24],
            ['2014-05-01', 20],
            ['2014-06-01', 24],
            ['2014-07-01', 21],
            ['2014-08-01', 22],
            ['2014-09-01', 22],
            ['2014-10-01', 30],
            ['2014-11-01', 34],
            ['2014-12-01', 29],
            ['2015-01-01', 41],
            ['2015-02-01', 25],
            ['2015-03-01', 30],
            ['2015-04-01', 44],
            ['2015-05-01', 33],
            ['2015-06-01', 27],
            ['2015-07-01', 38],
            ['2015-08-01', 37],
            ['2015-09-01', 33],
            ['2015-10-01', 42],
            ['2015-11-01', 51],
            ['2015-12-01', 40],
            ['2016-01-01', 41],
            ['2016-02-01', 28],
            ['2016-03-01', 37],
            ['2016-04-01', 45],
            ['2016-05-01', 36],
            ['2016-06-01', 37],
            ['2016-07-01', 37],
            ['2016-08-01', 38],
            ['2016-09-01', 45],
            ['2016-10-01', 40],
            ['2016-11-01', 44],
            ['2016-12-01', 44],
            ['2017-01-01', 43],
            ['2017-02-01', 22],
            ['2017-03-01', 32],
            ['2017-04-01', 44],
            ['2017-05-01', 35],
            ['2017-06-01', 33],
            ['2017-07-01', 41],
            ['2017-08-01', 30],
            ['2017-09-01', 50],
            ['2017-10-01', 28],
            ['2017-11-01', 44],
            ['2017-12-01', 39],
            ['2018-01-01', 45],
            ['2018-02-01', 29],
            ['2018-03-01', 29],
            ['2018-04-01', 49],
            ['2018-05-01', 38],
            ['2018-06-01', 45],
            ['2018-07-01', 41],
            ['2018-08-01', 30],
            ['2018-09-01', 32],
            ['2018-10-01', 37],
            ['2018-11-01', 45],
            ['2018-12-01', 49],
            ['2019-01-01', 40],
            ['2019-02-01', 35],
            ['2019-03-01', 32],
            ['2019-04-01', 40],
            ['2019-05-01', 32],
            ['2019-06-01', 42],
            ['2019-07-01', 32],
            ['2019-08-01', 40],
            ['2019-09-01', 34],
            ['2019-10-01', 40],
            ['2019-11-01', 37],
            ['2019-12-01', 43],
            ['2020-01-01', 35],
            ['2020-02-01', 33],
            ['2020-03-01', 30],
            ['2020-04-01', 44],
            ['2020-05-01', 35],
            ['2020-06-01', 30],
            ['2020-07-01', 37],
            ['2020-08-01', 28],
            ['2020-09-01', 37],
            ['2020-10-01', 39],
            ['2020-11-01', 28],
            ['2020-12-01', 31],
            ['2021-01-01', 33],
            ['2021-02-01', 28],
            ['2021-03-01', 39],
            ['2021-04-01', 27],
            ['2021-05-01', 37],
            ['2021-06-01', 32],
            ['2021-07-01', 37],
            ['2021-08-01', 29],
            ['2021-09-01', 33],
            ['2021-10-01', 37],
            ['2021-11-01', 32],
            ['2021-12-01', 31],
            ['2022-01-01', 51],
            ['2022-02-01', 33],
            ['2022-03-01', 47],
            ['2022-04-01', 24],
            ['2022-05-01', 33],
            ['2022-06-01', 41],
            ['2022-07-01', 36],
            ['2022-08-01', 31],
            ['2022-09-01', 28],
            ['2022-10-01', 38],
            ['2022-11-01', 38],
            ['2022-12-01', 32],
            ['2023-01-01', 46],
            ['2023-02-01', 63],
            ['2023-03-01', 59],
            ['2023-04-01', 43],
            ['2023-05-01', 42],
            ['2023-06-01', 38],
            ['2023-07-01', 38],
            ['2023-08-01', 42],
            ['2023-09-01', 45],
            ['2023-10-01', 50],
            ['2023-11-01', 67],
            ['2023-12-01', 64],
            ['2024-01-01', 64],
            ['2024-02-01', 65],
            ['2024-03-01', 48],
            ['2024-04-01', 63],
            ['2024-05-01', 65],
            ['2024-06-01', 54],
            ['2024-07-01', 44],
            ['2024-08-01', 50],
            ['2024-09-01', 51],
            ['2024-10-01', 72],
            ['2024-11-01', 49],
            ['2024-12-01', 97],
            ['2025-01-01', 93],
            ['2025-02-01', 65],
            ['2025-03-01', 51],
            ['2025-04-01', 73],
            ['2025-05-01', 100],
            ['2025-06-01', 49],
            ['2025-07-01', 73],
            ['2025-08-01', 50],
            ['2025-09-01', 57],
            ['2025-10-01', 71],
            ['2025-11-01', 73],
            ['2025-12-01', 86],
            ['2026-01-01', 60],
            ['2026-02-01', 84],
            ['2026-03-01', 82],
            ['2026-04-01', 76],
            ['2026-05-01', 78],
            ['2026-06-01', 70],
            ['2026-07-01', 69],
            ['2026-08-01', 67],
            ['2026-09-01', 66],
            ['2026-10-01', 70],
            ['2026-11-01', 79]
        ],
        tooltip: {
            xDateFormat: '%B %Y',
            valueSuffix: ' % of best month'
        }
    }, {
        yAxis: 1,
        name: 'Highsoft employees',
        id: 'employees',
        type: 'area',
        step: 'left',
        tooltip: {
            headerFormat:
                '<span style="font-size: 11px;color:#666">{point.x:%B %e,' +
                ' %Y}</span><br>',
            pointFormat: '{point.name}<br><b>{point.y}</b>',
            valueSuffix: ' employees'
        },
        data: employees
    }]
};

// Add flags for important milestones.
if (Highcharts.Series.types.flags) {
    const flagsSeries: Highcharts.SeriesFlagsOptions[] = [{
        type: 'flags',
        name: 'Cloud',
        shape: 'squarepin',
        y: -80,
        data: [{
            x: '2014-05-01',
            text: 'Highcharts Cloud Beta',
            title: 'Cloud'
        }],
        showInLegend: false
    }, {
        type: 'flags',
        name: 'Highmaps',
        shape: 'squarepin',
        y: -55,
        data: [{
            x: '2014-06-13',
            text: 'Highmaps version 1.0 released',
            title: 'Maps'
        }],
        showInLegend: false
    }, {
        type: 'flags',
        name: 'Gantt',
        shape: 'squarepin',
        y: -55,
        data: [{
            x: '2018-10-17',
            text: 'Highcharts Gantt version 1.0 released',
            title: 'Gantt'
        }],
        showInLegend: false
    }, {
        type: 'flags',
        name: 'Highcharts GPT',
        shape: 'squarepin',
        y: -55,
        data: [{
            x: '2023-05-05',
            text: 'Highcharts GPT (powered by ChatGPT) released',
            title: 'Highcharts GPT'
        }],
        showInLegend: false
    }, {
        type: 'flags',
        name: 'Dashboards',
        shape: 'squarepin',
        y: -80,
        data: [{
            x: '2023-06-29',
            text: 'Highcharts Dashboards released',
            title: 'Dashboards'
        }],
        showInLegend: false
    }, {
        type: 'flags',
        name: 'Grid Pro',
        shape: 'squarepin',
        y: -55,
        data: [{
            x: '2026-05-06',
            text: 'Highcharts Grid Pro released',
            title: 'Grid Pro'
        }],
        showInLegend: false
    }, {
        type: 'flags',
        name: 'Highcharts',
        shape: 'circlepin',
        data: [{
            x: '2009-11-27',
            text: 'Highcharts version 1.0 released',
            title: '1.0'
        }, {
            x: '2010-07-13',
            text: 'Ported from canvas to SVG rendering',
            title: '2.0'
        }, {
            x: '2010-11-23',
            text: 'Dynamically resize and scale to text labels',
            title: '2.1'
        }, {
            x: '2011-10-18',
            text: 'Highcharts Stock version 1.0 released',
            title: 'Stock',
            shape: 'squarepin'
        }, {
            x: '2012-08-24',
            text: 'Gauges, polar charts and range series',
            title: '2.3'
        }, {
            x: '2013-03-22',
            text: 'Multitouch support, more series types',
            title: '3.0'
        }, {
            x: '2014-04-22',
            text: '3D charts, heatmaps',
            title: '4.0'
        }, {
            x: '2016-09-29',
            text:
                'Styled mode, responsive options, accessibility, ' +
                'chart.update',
            title: '5.0'
        }, {
            x: '2017-10-04',
            text: 'Annotations, Boost, Series labels, new series types',
            title: '6.0'
        }, {
            x: '2018-12-11',
            text: 'Sonification, TypeScript (beta), new series types',
            title: '7.0'
        }, {
            x: '2019-12-10',
            text: 'Accessibility, data sorting, marker clusters',
            title: '8.0'
        }, {
            x: '2021-02-02',
            text:
                'Improved security, accessibility options, zoom by ' +
                'single touch',
            title: '9.0'
        }, {
            x: '2022-03-07',
            text:
                'Bread crumbs, improved Boost pixel ratio, ' +
                'threshold alignment in charts with multiple axes',
            title: '10.0'
        }, {
            x: '2023-04-27',
            text:
                'Design upgrade, Faster codebase, Flow maps, ' +
                'Pictorial charts, Treegraphs, Geographical heatmaps,' +
                ' Audio charts',
            title: '11.0'
        }, {
            x: '2024-11-27',
            text:
                'Simplified module imports, smaller builds, ' +
                'locale-aware dates, date string support, ' +
                'improved title layout',
            title: '12.0'
        }, {
            x: '2026-06-11',
            text:
                'Light and dark color palettes, redesigned gauges, ' +
                'DataTable input, improved animations, experimental ' +
                'module autoloading',
            title: '13.0'
        }],
        showInLegend: false
    }, {
        type: 'flags',
        name: 'Events',
        y: -60,
        data: [{
            x: '2012-11-01',
            text:
                'Highsoft won "Entrepeneur of the Year" in Sogn og ' +
                'Fjordane, Norway',
            title: 'Award'
        }, {
            x: '2012-12-25',
            text:
                'Packt Publishing published <em>Learning ' +
                'Highcharts by Example</em>. Since then, many other ' +
                'books are written about Highcharts.',
            title: 'First book'
        }, {
            x: '2013-05-25',
            text: 'Highsoft nominated Norway`s Startup of the Year',
            title: 'Award'
        }, {
            x: '2014-05-25',
            text:
                'Highsoft nominated Best Startup in Nordic Startup Awards',
            title: 'Award'
        }, {
            x: '2018-12-13',
            text:
                'Highsoft nominated Best Startup in Nordic Startup Awards',
            title: 'Award'
        }, {
            x: '2017-10-20',
            text:
                'Highsoft nominated Best Startup in Nordic Startup Awards',
            title: 'Award'
        }],
        onSeries: 'revenue',
        showInLegend: false
    }];

    options.series = [
        ...(options.series ?? []),
        ...flagsSeries
    ];
}

// Office timeline behind the area charts
options.series = [
    ...(options.series ?? []),
    {
        type: 'xrange',
        name: 'Offices',
        yAxis: 'offices',
        zIndex: -1,
        pointWidth: 18,
        borderRadius: 3,
        borderWidth: 0,
        colorByPoint: false,
        color: 'rgba(135, 149, 168, 0.25)',
        showInLegend: false,
        dataLabels: {
            enabled: true,
            format: '{point.name}',
            align: 'left',
            verticalAlign: 'middle',
            inside: true,
            crop: false,
            overflow: 'allow',
            style: {
                color: '#777777',
                fontSize: '11px',
                fontWeight: 'normal',
                textOutline: 'none'
            }
        },
        tooltip: {
            headerFormat: '',
            pointFormat:
                '<b>{point.name}</b><br>' +
                '{point.x:%B %Y} – {point.x2:%B %Y}'
        },
        // Date strings are valid x/x2 values - cast until typings allow them.
        data: offices as unknown as Highcharts.XrangePointOptionsObject[]
    }
];

Highcharts.chart('container', options);
