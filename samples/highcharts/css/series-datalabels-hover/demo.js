Highcharts.chart('container', {

    chart: {
        type: 'column'
    },

    title: {
        text: 'Showing data labels on series hover'
    },

    subtitle: {
        text: 'Hover a series or its legend item to see its values'
    },

    xAxis: {
        categories: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
    },

    yAxis: {
        title: {
            text: 'Orders'
        },
        stackLabels: {
            enabled: true
        }
    },

    plotOptions: {
        column: {
            stacking: 'normal',
            // The labels are hidden by CSS until their series is hovered
            dataLabels: {
                enabled: true
            }
        }
    },

    series: [{
        name: 'Books',
        data: [12, 15, 11, 14, 16, 13]
    }, {
        name: 'Electronics',
        data: [24, 21, 26, 28, 25, 30]
    }, {
        name: 'Clothing',
        data: [18, 16, 20, 23, 27, 29]
    }, {
        name: 'Toys',
        data: [9, 8, 10, 11, 12, 14]
    }, {
        name: 'Garden',
        data: [4, 6, 12, 19, 22, 20]
    }, {
        name: 'Sports',
        data: [11, 13, 14, 15, 17, 19]
    }, {
        name: 'Beauty',
        data: [14, 17, 15, 16, 18, 17]
    }, {
        name: 'Grocery',
        data: [21, 20, 22, 21, 23, 24]
    }, {
        name: 'Furniture',
        data: [7, 6, 8, 9, 8, 10]
    }, {
        name: 'Pet supplies',
        data: [10, 11, 10, 12, 13, 12]
    }]
});
