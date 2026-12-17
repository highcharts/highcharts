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

    if (this.chartWidth < 530) {
        return;
    }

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

    // Employee image overlay
    const empImage = this.renderer
        .path(path)
        .attr({
            zIndex: 7,
            opacity: 0,
            stroke: badgeColor,
            'stroke-width': 1
        })
        .add(badgeGroup);

    // Find time difference in years
    let diff = (new Date().getTime() - new Date(2009, 10, 27).getTime()) / 1000;
    diff /= 60 * 60 * 24;

    const yearsSince = Math.abs(Math.round(diff / 365.25));

    // Anniversary number
    const big5 = this.renderer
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

    big5.attr({
        x: centerX - big5.getBBox().width / 2,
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

    // Prepare mouseover
    const renderer = this.renderer;
    const employeesSeries = this.get('employees') as Highcharts.Series & {
        points: Array<Highcharts.Point & { image?: string }>;
    };

    if (renderer.defs && employeesSeries) {
        employeesSeries.points.forEach((
            point: Highcharts.Point & { image?: string }
        ) => {
            let pattern: Highcharts.SVGElement | undefined;

            if (point.image) {
                pattern = renderer
                    .createElement('pattern')
                    .attr({
                        id: 'pattern-' + point.image,
                        patternUnits: 'userSpaceOnUse',
                        width: 400,
                        height: 400
                    })
                    .add(renderer.defs);

                renderer
                    .image(
                        'https://www.highcharts.com/images/employees2014/' +
                        point.image +
                        '.jpg',
                        centerX - 80,
                        centerY - 80,
                        160,
                        213
                    )
                    .add(pattern);

                Highcharts.addEvent(point, 'mouseOver', function () {
                    empImage
                        .attr({
                            fill: 'url(#pattern-' + point.image + ')'
                        })
                        .animate({ opacity: 1 }, { duration: 500 });
                });

                Highcharts.addEvent(point, 'mouseOut', function () {
                    empImage.animate({ opacity: 0 }, { duration: 500 });
                });
            }
        });
    }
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
    { x: 1793487600000, y: 60 }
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
            fillOpacity: 0.5,
            zIndex: 1
        },
        series: {
            marker: {
                enabled: false,
                symbol: 'circle',
                radius: 2
            }
        },
        flags: {
            zIndex: 3,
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
            [1259622000000, 10],
            [1262300400000, 9],
            [1264978800000, 8],
            [1267398000000, 9],
            [1270072800000, 8],
            [1272664800000, 8],
            [1275343200000, 8],
            [1277935200000, 9],
            [1280613600000, 10],
            [1283292000000, 10],
            [1285884000000, 12],
            [1288566000000, 10],
            [1291158000000, 11],
            [1293836400000, 10],
            [1296514800000, 9],
            [1298934000000, 11],
            [1301608800000, 9],
            [1304200800000, 9],
            [1306879200000, 10],
            [1309471200000, 9],
            [1312149600000, 9],
            [1314828000000, 11],
            [1317420000000, 13],
            [1320102000000, 11],
            [1322694000000, 13],
            [1325372400000, 11],
            [1328050800000, 9],
            [1330556400000, 15],
            [1333231200000, 12],
            [1335823200000, 12],
            [1338501600000, 14],
            [1341093600000, 12],
            [1343772000000, 13],
            [1346450400000, 15],
            [1349042400000, 18],
            [1351724400000, 15],
            [1354316400000, 17],
            [1356994800000, 16],
            [1359673200000, 12],
            [1362092400000, 14],
            [1364767200000, 18],
            [1367359200000, 18],
            [1370037600000, 19],
            [1372629600000, 21],
            [1375308000000, 23],
            [1377986400000, 21],
            [1380578400000, 23],
            [1383260400000, 23],
            [1385852400000, 21],
            [1388530800000, 20],
            [1391209200000, 18],
            [1393628400000, 18],
            [1396303200000, 24],
            [1398895200000, 20],
            [1401573600000, 24],
            [1404165600000, 21],
            [1406844000000, 22],
            [1409522400000, 22],
            [1412114400000, 30],
            [1414796400000, 34],
            [1417388400000, 29],
            [1420066800000, 41],
            [1422745200000, 25],
            [1425164400000, 30],
            [1427839200000, 44],
            [1430431200000, 33],
            [1433109600000, 27],
            [1435701600000, 38],
            [1438380000000, 37],
            [1441058400000, 33],
            [1443650400000, 42],
            [1446332400000, 51],
            [1448924400000, 40],
            [1451602800000, 41],
            [1454281200000, 28],
            [1456786800000, 37],
            [1459461600000, 45],
            [1462053600000, 36],
            [1464732000000, 37],
            [1467324000000, 37],
            [1470002400000, 38],
            [1472680800000, 45],
            [1475272800000, 40],
            [1477954800000, 44],
            [1480546800000, 44],
            [1483225200000, 43],
            [1485903600000, 22],
            [1488322800000, 32],
            [1490997600000, 44],
            [1493589600000, 35],
            [1496268000000, 33],
            [1498860000000, 41],
            [1501538400000, 30],
            [1504216800000, 50],
            [1506808800000, 28],
            [1509490800000, 44],
            [1512082800000, 39],
            [1514761200000, 45],
            [1517439600000, 29],
            [1519858800000, 29],
            [1522533600000, 49],
            [1525125600000, 38],
            [1527804000000, 45],
            [1530396000000, 41],
            [1533074400000, 30],
            [1535752800000, 32],
            [1538344800000, 37],
            [1541026800000, 45],
            [1543618800000, 49],
            [1546297200000, 40],
            [1548975600000, 35],
            [1551394800000, 32],
            [1554069600000, 40],
            [1556661600000, 32],
            [1559340000000, 42],
            [1561932000000, 32],
            [1564610400000, 40],
            [1567288800000, 34],
            [1569880800000, 40],
            [1572562800000, 37],
            [1575154800000, 43],
            [1577833200000, 35],
            [1580511600000, 33],
            [1583017200000, 30],
            [1585692000000, 44],
            [1588284000000, 35],
            [1590962400000, 30],
            [1593554400000, 37],
            [1596232800000, 28],
            [1598911200000, 37],
            [1601503200000, 39],
            [1604185200000, 28],
            [1606777200000, 31],
            [1609455600000, 33],
            [1612134000000, 28],
            [1614553200000, 39],
            [1617228000000, 27],
            [1619820000000, 37],
            [1622498400000, 32],
            [1625090400000, 37],
            [1627768800000, 29],
            [1630447200000, 33],
            [1633039200000, 37],
            [1635721200000, 32],
            [1638313200000, 31],
            [1640991600000, 51],
            [1643670000000, 33],
            [1646089200000, 47],
            [1648764000000, 24],
            [1651356000000, 33],
            [1654034400000, 41],
            [1656626400000, 36],
            [1659304800000, 31],
            [1661983200000, 28],
            [1664575200000, 38],
            [1667257200000, 38],
            [1669849200000, 32],
            [1672527600000, 46],
            [1675206000000, 63],
            [1677625200000, 59],
            [1680300000000, 43],
            [1682892000000, 42],
            [1685570400000, 38],
            [1688162400000, 38],
            [1690840800000, 42],
            [1693519200000, 45],
            [1696111200000, 50],
            [1698793200000, 67],
            [1701385200000, 64],
            [1704063600000, 64],
            [1706742000000, 65],
            [1709247600000, 48],
            [1711922400000, 63],
            [1714514400000, 65],
            [1717192800000, 54],
            [1719784800000, 44],
            [1722463200000, 50],
            [1725141600000, 51],
            [1727733600000, 72],
            [1730415600000, 49],
            [1733007600000, 97],
            [1735686000000, 93],
            [1738364400000, 65],
            [1740783600000, 51],
            [1743458400000, 73],
            [1746050400000, 100],
            [1748728800000, 49],
            [1751320800000, 73],
            [1753999200000, 50],
            [1756677600000, 57],
            [1759269600000, 71],
            [1761951600000, 73],
            [1764543600000, 86],
            [1767222000000, 60],
            [1769900400000, 84],
            [1772319600000, 82],
            [1774994400000, 76],
            [1777586400000, 78],
            [1780264800000, 70],
            [1782856800000, 69],
            [1785535200000, 67],
            [1788213600000, 66],
            [1790805600000, 70],
            [1793487600000, 79]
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
        zIndex: 0,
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
        data: offices
    }
];

Highcharts.chart('container', options);
