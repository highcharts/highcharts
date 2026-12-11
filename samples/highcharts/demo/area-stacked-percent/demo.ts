const dataTable = new Highcharts.Data({
    csv: document.getElementById('data').innerText
}).getDataTable();

Highcharts.chart('container', {
    dataTable,
    chart: {
        type: 'area',
        plotBorderWidth: 1,
        plotBorderRadius: 5
    },
    title: {
        text: 'Norway\'s electric car revolution',
        align: 'left'
    },
    subtitle: {
        text: 'Monthly share of new passenger cars by powertrain'
    },
    accessibility: {
        point: {
            valueDescriptionFormat:
                '{index}. {xDescription}, {point.y} cars, ' +
                '{point.percentage:.1f}%.'
        }
    },
    xAxis: {
        type: 'datetime',
        lineWidth: 0,
        minPadding: 0,
        maxPadding: 0,
        tickWidth: 0,
        gridLineWidth: 1
    },
    legend: {
        align: 'left',
        reversed: true
    },
    yAxis: {
        labels: {
            format: '{value}%'
        },
        title: {
            text: null
        },
        opposite: true
    },
    tooltip: {
        pointFormat: '<span style="color:{series.color}">{series.name}</span>' +
            ': <b>{point.percentage:.1f}%</b> ({point.y} cars)<br/>',
        split: true
    },
    plotOptions: {
        area: {
            dataMapping: {
                x: 'Month'
            },
            label: {
                style: {
                    fontSize: '1.4em',
                    opacity: 0.4
                }
            },
            // The default legend.symbolRadius renders it a circle
            legendSymbol: 'rectangle',
            lineWidth: 0,
            marker: {
                enabled: false
            },
            stacking: 'percent'
        }
    },
    series: [{
        dataMapping: {
            y: 'Electric'
        }
    }, {
        dataMapping: {
            y: 'Plugin hybrid'
        }
    }, {
        dataMapping: {
            y: 'Non-plugin hybrid'
        }
    }, {
        dataMapping: {
            y: 'Petrol'
        }
    }, {
        dataMapping: {
            y: 'Diesel'
        }
    }],
    exporting: {
        csv: {
            dateFormat: '%Y, %b'
        }
    },
    credits: {
        href: null,
        text: 'Data: SVV/OFV via Robbie Andrew, <a href="https://robbieandrew.github.io/carsales/">robbieandrew</a> (CC BY 4.0)'
    }
} satisfies Highcharts.Options);
