const n = 1e6,
    start = Date.UTC(2020, 0, 1);

// Each renderer gets its own copy, since appending mutates the columns,
// and its own run of the same generator, so the three draw one series.
function columns() {
    const x = new Float64Array(n),
        y = new Float64Array(n);

    let seed = 1,
        value = 0;

    const random = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
    };

    for (let i = 0; i < n; i++) {
        x[i] = start + i * 1000;
        value += Math.sin(i / 1500) * 0.05 + (random() - 0.5);
        y[i] = value;
    }

    return { x: x, y: y };
}

const renderers = [{
    id: 'svg',
    label: 'SVG',
    // Boost is loaded on this page, so the plain renderer has to say so.
    series: { type: 'line', boostThreshold: 0 }
}, {
    id: 'boost',
    label: 'Boost',
    series: { type: 'line', boostThreshold: 1000 }
}, {
    id: 'gpu',
    label: 'GPU series',
    series: { type: 'gpuline' }
}];

const charts = {};

function options(series) {
    return {
        chart: { animation: false, height: 260 },
        plotOptions: { series: { animation: false } },
        title: { text: null },
        xAxis: { type: 'datetime' },
        yAxis: { title: { text: '' } },
        legend: { enabled: false },
        credits: { enabled: false },
        series: [Highcharts.merge(series, {
            lineWidth: 1,
            name: 'Measurement',
            dataTable: { columns: columns() }
        })]
    };
}

function cell(id, row, text) {
    document.getElementById(id + '-' + row).textContent = text;
}

function ms(value) {
    return value.toFixed(0) + ' ms';
}

// One renderer at a time, so the page freezing is attributable to the
// one being measured rather than to all three at once.
function measure(renderer) {
    const container = document.getElementById(renderer.id);

    if (charts[renderer.id]) {
        charts[renderer.id].destroy();
    }

    const t0 = performance.now();

    charts[renderer.id] = Highcharts.chart(
        container, options(renderer.series)
    );
    cell(renderer.id, 'load', ms(performance.now() - t0));

    const chart = charts[renderer.id],
        axis = chart.xAxis[0],
        { dataMin, dataMax } = axis.getExtremes(),
        span = dataMax - dataMin,
        t1 = performance.now();

    axis.setExtremes(dataMin + span * 0.25, dataMin + span * 0.75);
    cell(renderer.id, 'zoom', ms(performance.now() - t1));
    axis.setExtremes(void 0, void 0);

    const series = chart.series[0],
        table = series.dataTable,
        at = table.rowCount,
        t2 = performance.now();

    table.setRow({ x: start + at * 1000, y: 0 }, at);
    series.isDirty = true;
    series.isDirtyData = true;
    chart.redraw(false);
    cell(renderer.id, 'point', ms(performance.now() - t2));
}

// Yield between renderers, so each result paints before the next one
// blocks the thread.
function runAll() {
    const button = document.getElementById('run');

    button.disabled = true;
    ['load', 'zoom', 'point'].forEach(row => {
        renderers.forEach(r => cell(r.id, row, '…'));
    });

    let i = 0;

    const next = () => {
        if (i >= renderers.length) {
            button.disabled = false;
            return;
        }
        measure(renderers[i++]);
        setTimeout(next, 50);
    };

    setTimeout(next, 50);
}

document.getElementById('run').addEventListener('click', runAll);

renderers.forEach(r => measure(r));
