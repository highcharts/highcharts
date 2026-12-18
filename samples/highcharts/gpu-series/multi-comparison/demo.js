const CHARTS = 100,
    POINTS = 1000,
    start = Date.UTC(2020, 0, 1);

// One series, drawn by whichever renderer is selected. Boost needs its
// threshold lowered to reach a thousand points at all, and SVG needs it
// at zero to opt out while the module is loaded.
const RENDERERS = {
    gpu: { type: 'gpuline' },
    boost: { type: 'line', boostThreshold: 1 },
    svg: { type: 'line', boostThreshold: 0 }
};

const charts = [];

// Seeded, so every renderer and every run draws the same hundred series.
function columns(index) {
    const x = new Float64Array(POINTS),
        y = new Float64Array(POINTS);

    let seed = index + 1,
        value = 0;

    for (let i = 0; i < POINTS; i++) {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        x[i] = start + i * 60000;
        value += Math.sin(i / 40) * 0.6 + (seed / 4294967296 - 0.5) * 2;
        y[i] = value;
    }

    return { x: x, y: y };
}

function selected() {
    return document.querySelector('input[name="renderer"]:checked').value;
}

function destroyAll() {
    while (charts.length) {
        charts.pop().destroy();
    }
}

function build() {
    const series = RENDERERS[selected()],
        grid = document.getElementById('grid'),
        readout = document.getElementById('readout');

    destroyAll();
    grid.textContent = '';
    readout.textContent = 'Drawing…';

    // Yield once, so the readout paints before the thread is taken.
    setTimeout(() => {
        const cells = [];

        for (let i = 0; i < CHARTS; i++) {
            const cell = document.createElement('div');

            cell.className = 'cell';
            grid.appendChild(cell);
            cells.push(cell);
        }

        const t0 = performance.now();

        for (let i = 0; i < CHARTS; i++) {
            charts.push(Highcharts.chart(cells[i], {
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
                    dataTable: { columns: columns(i) }
                })]
            }));
        }

        const total = performance.now() - t0;

        // What a dashboard actually does after the first paint: every
        // chart redrawn once, as a resize or a theme change would.
        const t1 = performance.now();

        charts.forEach(chart => chart.redraw(false));

        const redraw = performance.now() - t1;

        readout.textContent =
            CHARTS + ' charts × ' + POINTS.toLocaleString('en-US') +
            ' points — built in ' + total.toFixed(0) + ' ms (' +
            (total / CHARTS).toFixed(1) + ' ms each), redrawn in ' +
            redraw.toFixed(0) + ' ms';
    }, 50);
}

document.querySelectorAll('input[name="renderer"]').forEach(input => {
    input.addEventListener('change', build);
});
document.getElementById('rebuild').addEventListener('click', build);

build();
