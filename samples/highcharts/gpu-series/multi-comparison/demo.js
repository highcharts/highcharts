const CHARTS = 200,
    POINTS = 5000,
    start = Date.UTC(2020, 0, 1);

// One series, drawn by whichever renderer is selected. Boost needs its
// threshold lowered to reach this size at all, and SVG needs it at zero
// to opt out while the module is loaded.
const RENDERERS = {
    gpu: { type: 'gpuline' },
    boost: { type: 'line', boostThreshold: 1 },
    svg: { type: 'line', boostThreshold: 0 }
};

const charts = [];

// Seeded, so every renderer and every run draws the same series.
function columns(index) {
    const x = new Float64Array(POINTS),
        y = new Float64Array(POINTS);

    // Period and swing vary with the chart, so a wall of them reads as
    // two hundred series rather than as one repeated.
    const period = 60 + (index % 7) * 55,
        swing = 0.3 + (index % 5) * 0.4;

    let seed = index + 1,
        value = 0;

    for (let i = 0; i < POINTS; i++) {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        x[i] = start + i * 60000;
        value += Math.sin(i / period) * swing +
            (seed / 4294967296 - 0.5) * 2;
        y[i] = value;
    }

    return { x: x, y: y };
}

function options(series, data) {
    return {
        chart: {
            animation: false,
            height: 90,
            margin: [2, 2, 2, 2]
        },
        plotOptions: { series: { animation: false } },
        title: { text: null },
        xAxis: { visible: false, type: 'datetime' },
        yAxis: { visible: false, title: { text: '' } },
        legend: { enabled: false },
        credits: { enabled: false },
        tooltip: { enabled: false },
        series: [Highcharts.merge(series, {
            lineWidth: 1,
            dataTable: { columns: data }
        })]
    };
}

function selected() {
    return document.querySelector('input[name="renderer"]:checked').value;
}

function destroyAll() {
    while (charts.length) {
        charts.pop().destroy();
    }
}

function enable(on) {
    document.getElementById('rebuild').disabled = !on;
    document.querySelectorAll('input[name="renderer"]').forEach(input => {
        input.disabled = !on;
    });
}

function build() {
    const series = RENDERERS[selected()],
        grid = document.getElementById('grid'),
        readout = document.getElementById('readout');

    enable(false);
    destroyAll();
    grid.textContent = '';
    readout.textContent = 'Preparing…';

    // Yield once, so the readout paints before the thread is taken.
    setTimeout(() => {
        // Cells and columns are built outside the clock. They are the
        // same work whichever renderer draws them, and a million points
        // of data generation would otherwise be added to all three.
        const cells = [],
            data = [];

        for (let i = 0; i < CHARTS; i++) {
            const cell = document.createElement('div');

            cell.className = 'cell';
            grid.appendChild(cell);
            cells.push(cell);
            data.push(columns(i));
        }

        const t0 = performance.now();

        for (let i = 0; i < CHARTS; i++) {
            charts.push(Highcharts.chart(cells[i], options(series, data[i])));
        }

        const built = performance.now() - t0;

        // The thread is free here, but the frame carrying the result has
        // not been composited yet, so the wait a viewer sees is longer.
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                const onScreen = performance.now() - t0;

                // What a dashboard does after the first paint: every
                // chart redrawn once, as a resize would.
                const t1 = performance.now();

                charts.forEach(chart => chart.redraw(false));

                const redrawn = performance.now() - t1;

                readout.textContent =
                    CHARTS + ' charts × ' +
                    POINTS.toLocaleString('en-US') + ' points — built in ' +
                    built.toFixed(0) + ' ms (' +
                    (built / CHARTS).toFixed(1) + ' ms each), on screen ' +
                    'after ' + onScreen.toFixed(0) + ' ms, all redrawn in ' +
                    redrawn.toFixed(0) + ' ms';
                enable(true);
            });
        });
    }, 50);
}

/**
 * The device arrives asynchronously, and a GPU series built before it
 * draws nothing and redraws itself once it lands. One throwaway chart
 * is held until it reports points on the card, so the first measurement
 * cannot time an empty pass. `gpu` is internal; nothing but a benchmark
 * should reach for it.
 */
function warmUp(done) {
    const cell = document.createElement('div');

    cell.style.cssText =
        'position:absolute;left:-9999px;width:200px;height:100px';
    document.body.appendChild(cell);

    const probe = Highcharts.chart(cell, options(
        { type: 'gpuline' },
        { x: new Float64Array([0, 1, 2]), y: new Float64Array([0, 1, 0]) }
    ));

    let frames = 0;

    const wait = () => {
        const drawn = probe.series[0].gpu && probe.series[0].gpu.count > 0;

        // Capped, so a browser without WebGPU still reaches the sample
        // and reports whatever the other two renderers can do.
        if (drawn || ++frames > 180) {
            probe.destroy();
            cell.remove();
            done();
            return;
        }
        requestAnimationFrame(wait);
    };

    wait();
}

document.querySelectorAll('input[name="renderer"]').forEach(input => {
    input.addEventListener('change', build);
});
document.getElementById('rebuild').addEventListener('click', build);

warmUp(build);
