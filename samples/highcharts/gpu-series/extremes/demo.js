const n = 1e7;

// An f32 holds an integer exactly up to 2^24, and these are row
// indices, so both columns cross to the card as their own bytes with
// no conversion on the way.
const x = new Float32Array(n),
    y = new Float32Array(n);

let value = 0;

for (let i = 0; i < n; i++) {
    x[i] = i;
    value += Math.sin(i / 20000) * 0.02 + (Math.random() - 0.5);
    y[i] = value;
}

const readout = document.getElementById('readout');

let zoomStart = 0;

const chart = Highcharts.chart('container', {
    chart: {
        zooming: { type: 'x' },
        events: {
            redraw: function () {
                if (zoomStart) {
                    const ms = performance.now() - zoomStart;

                    zoomStart = 0;
                    report(ms);
                }
            }
        }
    },
    title: {
        text: 'GPU series: ten million points'
    },
    subtitle: {
        text: 'Drag across the plot to zoom. The axis rescales from one ' +
            'entry per 1024 rows, not from the rows themselves.'
    },
    xAxis: {
        events: {
            // `setExtremes` runs before the redraw it triggers, which
            // `afterSetExtremes` does not: that one lands after it, and
            // timing from there reports the wait since the last zoom.
            setExtremes: function () {
                zoomStart = performance.now();
            }
        }
    },
    yAxis: {
        title: { text: '' }
    },
    legend: {
        enabled: false
    },
    tooltip: {
        pointFormat: 'Row {point.x:,.0f}: {point.y:.2f}'
    },
    series: [{
        type: 'gpuline',
        name: 'Random walk',
        hairline: true,
        // Thirteen thousand rows share a pixel here, so comparing by x
        // alone has no way to choose the one under the pointer and the
        // marker lands tens of pixels off. Plane distance costs 4.4 ms
        // a move at this size and puts it where it is aimed.
        findNearestPointBy: 'xy',
        dataTable: {
            columns: { x: x, y: y }
        }
    }]
});

function report(redrawMs) {
    const { min, max } = chart.xAxis[0].getExtremes(),
        from = Math.max(0, Math.ceil(min)),
        to = Math.min(n - 1, Math.floor(max));

    // The comparison, run only to fill in the readout: this is the loop
    // the axis would need if the extremes were not already indexed.
    const t0 = performance.now();

    let low = Infinity,
        high = -Infinity;

    for (let i = from; i <= to; i++) {
        const v = y[i];

        if (v < low) {
            low = v;
        }
        if (v > high) {
            high = v;
        }
    }

    const scanMs = performance.now() - t0;

    readout.textContent =
        (to - from + 1).toLocaleString('en-US') + ' rows in view — ' +
        'redrawn in ' + redrawMs.toFixed(1) + ' ms. ' +
        'Scanning those rows for min and max would take ' +
        scanMs.toFixed(1) + ' ms.';
}
