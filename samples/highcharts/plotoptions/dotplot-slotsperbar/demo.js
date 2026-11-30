Highcharts.chart('container', {

    chart: {
        type: 'dotplot'
    },

    title: {
        text: 'Items sold per month'
    },

    subtitle: {
        text: 'Three dots per row'
    },

    xAxis: {
        categories: ['January', 'February', 'March', 'April']
    },

    yAxis: {
        title: {
            text: 'Items'
        }
    },

    legend: {
        enabled: false
    },

    plotOptions: {
        dotplot: {
            itemPadding: 0.05,
            slotsPerBar: 3
        }
    },

    series: [{
        name: 'Items sold',
        data: [30, 38, 45, 33]
    }]

});
