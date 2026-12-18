Highcharts.chart('container', {
    chart: {
        type: 'dotplot'
    },
    title: {
        text: 'Items sold per month'
    },
    xAxis: {
        categories: ['January', 'February', 'March', 'April']
    },
    yAxis: {
        title: {
            text: 'Items'
        },
        max: 50
    },
    legend: {
        enabled: false
    },
    plotOptions: {
        dotplot: {
            groupPadding: 0.2,
            itemPadding: 0.05,
            pointPadding: 0.1,
            slotsPerColumn: 3
        }
    },
    series: [{
        data: [30, 38, 45, 33],
        name: 'Items sold'
    }]
});
