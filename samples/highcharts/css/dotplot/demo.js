Highcharts.chart('container', {

    chart: {
        type: 'dotplot',
        styledMode: true
    },

    title: {
        text: 'Styled mode dot plot'
    },

    subtitle: {
        text: 'Dot colors are defined in CSS'
    },

    xAxis: {
        categories: ['January', 'February', 'March', 'April']
    },

    yAxis: {
        max: 20,
        title: {
            text: 'Items'
        }
    },

    plotOptions: {
        dotplot: {
            slotsPerColumn: 2
        },
        series: {
            stacking: 'normal'
        }
    },

    series: [{
        name: 'Items sold',
        data: [4, 7, 3, 6]
    }, {
        name: 'Items bought',
        data: [5, 3, 8, 4]
    }]

});
