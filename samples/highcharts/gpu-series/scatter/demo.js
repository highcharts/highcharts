const n = 1e6;

// Two drifting clouds, so the shape is visible where the markers are
// dense enough to merge.
function cloud(offset, spread) {
    const x = new Float64Array(n / 2),
        y = new Float64Array(n / 2);

    for (let i = 0; i < n / 2; i++) {
        const t = i / (n / 2);

        x[i] = t * 1000;
        y[i] = offset + Math.sin(t * 12) * 30 +
            (Math.random() - 0.5) * spread;
    }

    return { x: x, y: y };
}

Highcharts.chart('container', {
    chart: {
        zooming: { type: 'xy' }
    },
    title: {
        text: 'A million markers on the GPU'
    },
    subtitle: {
        text: 'The same renderer as the line series, without the graph'
    },
    tooltip: {
        pointFormat: 'x: {point.x:.1f}, y: {point.y:.1f}'
    },
    series: [{
        type: 'gpuscatter',
        name: 'Upper',
        marker: { radius: 2 },
        dataTable: { columns: cloud(60, 40) }
    }, {
        type: 'gpuscatter',
        name: 'Lower',
        marker: { radius: 2, symbol: 'square' },
        dataTable: { columns: cloud(-40, 25) }
    }]
});
