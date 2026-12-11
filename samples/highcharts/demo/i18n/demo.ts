function renderChart() {
    Highcharts.chart('container', {
        chart: {
            type: 'column',
            zooming: {
                type: 'x'
            },
            events: {
                render: function () {
                    setTimeout(() => this.hideLoading(), 1000);
                }

            }
        },
        xAxis: {
            type: 'datetime',
            dateTimeLabelFormats: {
                month: '%[BY]'
            }
        },
        series: [
            {
                data: [
                    ['2025-01-01', 1],
                    ['2025-02-01', 2],
                    ['2025-03-01', 3],
                    ['2025-04-01', 4],
                    ['2025-05-01', 5],
                    ['2025-06-01', 6],
                    ['2025-07-01', 7],
                    ['2025-08-01', 8],
                    ['2025-09-01', 9],
                    ['2025-10-01', 10],
                    ['2025-11-01', 11],
                    ['2025-12-01', 12]
                ]
            },
            {
                data: [
                    ['2025-01-01', 2],
                    ['2025-02-01', 1],
                    ['2025-03-01', 4],
                    ['2025-04-01', 5],
                    ['2025-05-01', 2],
                    ['2025-06-01', 1],
                    ['2025-07-01', 2],
                    ['2025-08-01', 5],
                    ['2025-09-01', 6],
                    ['2025-10-01', 7],
                    ['2025-11-01', 1],
                    ['2025-12-01', 2]
                ]
            }
        ]
    } satisfies Highcharts.Options,
    function (this: Highcharts.Chart) {
        this.showLoading();
    });
}

renderChart();

const langSelect = document.querySelector(
    'select#lang-select'
) as HTMLSelectElement;
const container = document.querySelector('#container') as HTMLElement;

// The chart starts out in Chinese, loaded with the page
container.setAttribute('lang', 'zh-CN');

langSelect.addEventListener('change', (e: Event) => {
    void (async () => {
        const target = e.target as HTMLSelectElement;
        const lang = target.value === 'default' ? 'lang' : target.value;
        const src = `https://code.highcharts.com/i18n/${lang}.json`;

        const langOptions = await fetch(src)
            .then(response => response.json());

        Highcharts.setOptions({
            lang: langOptions
        });

        container.setAttribute(
            'lang',
            target.value === 'default' ? 'en' : target.value
        );

        // As the lang object is global we need to fully re-render the chart
        renderChart();
    })();
});
