const start = Date.UTC(2020, 0, 1),
    step = 1000,
    initial = 5e5;

const x = new Float64Array(initial),
    y = new Float64Array(initial);

let value = 0;

for (let i = 0; i < initial; i++) {
    x[i] = start + i * step;
    value += Math.sin(i / 1500) * 0.05 + (Math.random() - 0.5);
    y[i] = value;
}

const chart = Highcharts.chart('container', {
    chart: {
        zooming: { type: 'x' }
    },
    title: {
        text: 'GPU series: updating half a million points'
    },
    subtitle: {
        text: 'Appended rows send only the tail of the buffer'
    },
    xAxis: {
        type: 'datetime'
    },
    yAxis: {
        title: { text: '' }
    },
    legend: {
        enabled: false
    },
    series: [{
        type: 'gpuline',
        name: 'Measurement',
        lineWidth: 1,
        dataTable: {
            columns: { x: x, y: y }
        }
    }]
});

const readout = document.getElementById('readout');

let rows = initial,
    streaming = null;

function report(label, ms) {
    readout.textContent = rows.toLocaleString('en-US') + ' rows — ' +
        label + ' in ' + ms.toFixed(1) + ' ms';
}

function append(count) {
    const series = chart.series[0],
        table = series.dataTable,
        t0 = performance.now(),
        values = [];

    for (let i = 0; i < count; i++) {
        value += Math.sin((rows + i) / 1500) * 0.05 + (Math.random() - 0.5);
        values.push(value);
    }

    // Growing a typed-array column reallocates and copies it, which
    // `addPoint` triggers once per point. Writing the last row first
    // reaches the final length in one step, leaving the rest as plain
    // writes: a thousand points cost 18 ms this way against 861 ms.
    const last = rows + count - 1;

    table.setRow({ x: start + last * step, y: values[count - 1] }, last);

    for (let i = 0; i < count - 1; i++) {
        table.setRow(
            { x: start + (rows + i) * step, y: values[i] },
            rows + i
        );
    }

    rows += count;

    // What `addPoint` would have set.
    series.isDirty = true;
    series.isDirtyData = true;
    chart.redraw(false);

    report(
        'appended ' + count.toLocaleString('en-US'),
        performance.now() - t0
    );
}

// The contrast: new column objects are a rebuild, so every row crosses
// again rather than the tail alone.
function replaceAll() {
    const nextX = new Float64Array(rows),
        nextY = new Float64Array(rows),
        t0 = performance.now();

    let walk = 0;

    for (let i = 0; i < rows; i++) {
        nextX[i] = start + i * step;
        walk += Math.sin(i / 900) * 0.05 + (Math.random() - 0.5);
        nextY[i] = walk;
    }

    chart.series[0].update({
        dataTable: { columns: { x: nextX, y: nextY } }
    }, true);

    report('replaced every row', performance.now() - t0);
}

document.getElementById('one').addEventListener('click', () => append(1));
document.getElementById('thousand').addEventListener(
    'click', () => append(1000)
);
document.getElementById('replace').addEventListener('click', replaceAll);

document.getElementById('stream').addEventListener('click', function () {
    if (streaming) {
        clearInterval(streaming);
        streaming = null;
        this.textContent = 'Stream';
        return;
    }

    streaming = setInterval(() => append(10), 100);
    this.textContent = 'Stop';
});
