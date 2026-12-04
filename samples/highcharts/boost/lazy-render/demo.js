/**
 * Plugin for lazy rendering of multiple Highcharts charts once they appear in
 * the viewport. This may greatly improve performance when dealing with many
 * charts on a page.
 *
 * Last update: 2026-12-04
 */
(({ addEvent, Chart, merge, wrap }) => {

    wrap(
        Highcharts.Chart.prototype,
        'firstRender',
        function (proceed) {
            const chart = this,
                lazyRender = chart.options.chart?.lazyRender || {};

            if (lazyRender.enabled) {
                if (!chart.observer) {
                    chart.observerCallbacks = {};
                    chart.firstRenderFlag = true;
                    chart.observer = new IntersectionObserver(
                        entries => {
                            for (const entry of entries) {
                                Object.values(chart.observerCallbacks).forEach(
                                    ({ callback }) => callback(entry)
                                );
                            }
                        },
                        {
                            root: document.querySelector(
                                lazyRender.root || 'body'
                            ),
                            rootMargin: lazyRender.rootMargin ||
                                '0px 0px 0px 0px',
                            threshold: 0
                        }
                    );
                    chart.observer.observe(chart.renderTo);
                }
                chart.observerCallbacks.firstRender = {
                    callback: entry => {
                        if (!chart.container && entry.isIntersecting) {
                            proceed.apply(chart);
                            delete chart.observerCallbacks.firstRender;
                        }
                    }
                };
            } else {
                proceed.apply(chart);
            }
        }
    );
    wrap(
        Chart.prototype,
        'update',
        function (proceed, ...args) {
            const chart = this,
                options = args[0],
                lazyRender = chart.options.chart?.lazyRender || {};

            if (lazyRender.enabled) {
                if (!chart.container) {
                    chart.userOptions = merge(
                        chart.userOptions,
                        options
                    );
                    chart.options = merge(chart.options, options);
                    // Store/merge update callback
                    if (chart.observerCallbacks.update) {
                        chart.observerCallbacks.update.options = merge(
                            chart.observerCallbacks.update.options || {},
                            options
                        );
                    } else {
                        chart.observerCallbacks.update = {
                            options,
                            callback: entry => {
                                if (
                                    entry.isIntersecting &&
                                    chart.observerCallbacks.update
                                ) {
                                    const mergedOpts = chart.observerCallbacks
                                        .update.options;
                                    proceed.apply(chart, [
                                        mergedOpts,
                                        args[1],
                                        args[2],
                                        args[3]
                                    ]);
                                    delete chart.observerCallbacks.update;
                                }
                            }
                        };
                    }
                } else {
                    chart.observerCallbacks.update = {
                        options,
                        callback: entry => {
                            if (entry.isIntersecting) {
                                proceed.apply(chart, args);
                                delete chart.observerCallbacks.update;
                            }
                        }
                    };
                    const rect = chart.renderTo.getBoundingClientRect();
                    const observerMargin =
                        lazyRender.rootMargin ||
                        '0px 0px 0px 0px';
                    const margins = observerMargin
                        .split(' ')
                        .map(m => parseInt(m, 10));
                    const topMargin = margins[0] || 0;
                    const bottomMargin = margins[2] || 0;
                    const inView =
                        rect.top < window.innerHeight + topMargin &&
                        rect.bottom > -bottomMargin &&
                        rect.left < window.innerWidth &&
                        rect.right > 0;
                    if (inView) {
                        proceed.apply(chart, args);
                        delete chart.observerCallbacks.update;
                    }
                }
            } else {
                proceed.apply(chart, args);
            }
        }
    );
    addEvent(Chart, 'destroy', function () {
        if (this.observer) {
            this.observer.disconnect();
            delete this.observer;
        }
    });
})(Highcharts);

// Create 100 chart containers.
const parentContainer = document.getElementById('parent-container');
for (let i = 0; i < 100; i++) {
    const div = document.createElement('div');
    div.id = `container-${i}`;
    parentContainer.appendChild(div);
}

// Render counter.
let renderedCount = 0;
const renderedCountEl = document.getElementById('rendered-count');
function load() {
    renderedCount++;
    renderedCountEl.textContent = renderedCount;
}

// Create 100 charts with large datasets.
const startTime = performance.now();
for (let i = 0; i < 100; i++) {
    Highcharts.chart(`container-${i}`, {
        chart: {
            lazyRender: {
                enabled: true,
                root: '#parent-container',
                rootMargin: '100px 0px 0px 0px'
            },
            events: {
                load
            },
            type: ['line', 'area'][i % 2]
        },
        title: { text: `Chart ${i + 1}` },
        series: [
            {
                data: Array.from(
                    { length: 10000 },
                    (_, i) => Math.sin(i / 1000)
                ),
                color: `var(--highcharts-color-${i % 10})`
            }
        ]
    });
}
document.getElementById('initial-time').textContent = Math.round(
    performance.now() - startTime
);

// Update the 50th chart, this is possible even if it hasn't been rendered yet.
Highcharts.charts[49].update({
    title: {
        text: 'Updated Chart'
    },
    series: [{
        data: [1, 3, 2, 4],
        color: 'green'
    }]
});
