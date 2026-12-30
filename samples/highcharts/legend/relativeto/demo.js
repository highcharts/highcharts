Highcharts.chart('container', {
    title: {
        text: 'Legend aligned to the plot area'
    },
    subtitle: {
        text: 'The vertical legend starts at the top of the plot area'
    },
    xAxis: {
        categories: ['Q1', 'Q2', 'Q3', 'Q4']
    },
    yAxis: {
        title: {
            text: 'Revenue (USD million)'
        }
    },
    legend: {
        align: 'right',
        verticalAlign: 'top',
        layout: 'vertical',
        relativeTo: 'plotBox'
    },
    series: [{
        name: 'North',
        data: [43, 52, 57, 69]
    }, {
        name: 'South',
        data: [24, 32, 30, 36]
    }, {
        name: 'East',
        data: [11, 17, 16, 19]
    }, {
        name: 'West',
        data: [21, 26, 29, 31]
    }]
});
