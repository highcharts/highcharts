/**
 * Creates an SVG glow filter definition. Register it on a chart with
 * `glowEvents`, then reference it in CSS with `filter: url(#<name>)`.
 *
 * @param {string} name
 *        Filter id, used to reference it in CSS.
 * @param {string} lightColor
 *        Color of the tight inner glow.
 * @param {string} ambientColor
 *        Color of the wide outer glow.
 * @param {object} [options]
 *        Optional tuning of blur radius and opacity.
 * @return {object}
 *         Filter definition for `SVGRenderer.definition`.
 */
function createGlowFilter(name, lightColor, ambientColor, options = {}) {
    const {
        innerBlur = 2,
        outerBlur = 6,
        innerOpacity = 1,
        outerOpacity = 0.8
    } = options;

    const dropShadow = (stdDeviation, color, opacity, result) => ({
        tagName: 'feDropShadow',
        attributes: {
            in: 'SourceGraphic',
            dx: 0,
            dy: 0,
            stdDeviation,
            'flood-color': color,
            'flood-opacity': opacity,
            result
        }
    });

    return {
        tagName: 'filter',
        attributes: {
            id: name,
            x: '-100%',
            y: '-100%',
            width: '300%',
            height: '300%',
            'color-interpolation-filters': 'sRGB'
        },
        children: [
            dropShadow(innerBlur, lightColor, innerOpacity, 'innerGlow'),
            dropShadow(outerBlur, ambientColor, outerOpacity, 'outerGlow'),
            {
                tagName: 'feMerge',
                children: ['outerGlow', 'innerGlow', 'SourceGraphic']
                    .map(input => ({
                        tagName: 'feMergeNode',
                        attributes: { in: input }
                    }))
            }
        ]
    };
}

/**
 * Chart events that register the given filters on load. Used instead of the
 * `defs` option, which is only applied in styled mode.
 *
 * @param {...object} filters
 *        Filter definitions from `createGlowFilter`.
 * @return {object}
 *         Object for `chart.events`.
 */
function glowEvents(...filters) {
    return {
        load() {
            filters.forEach(filter => this.renderer.definition(filter));
        }
    };
}

(async () => {

    Dashboards.board('container', {
        gui: {
            layouts: [{
                id: 'layout-1',
                rows: [{
                    cells: [{
                        id: 'column-chart',
                        height: 200
                    }, {
                        id: 'donut-chart',
                        height: 200
                    }]
                }]
            }]
        },
        components: [{
            type: 'Highcharts',
            renderTo: 'column-chart',
            chartOptions: {
                chart: {
                    type: 'column',
                    backgroundColor: 'transparent',
                    events: glowEvents(
                        createGlowFilter(
                            'neonBlue',
                            '#D4EBFA',
                            '#3336FFFF'
                        )
                    )
                },
                title: false,
                legend: false,
                credits: false,
                xAxis: {
                    visible: false
                },
                yAxis: {
                    visible: false,
                    // Let the tallest column reach the top of the plot area
                    endOnTick: false,
                    maxPadding: 0
                },
                series: [{
                    color: '#D4EBFA',
                    borderWidth: 0,
                    // Tighter spacing than the 0.1 / 0.2 defaults
                    pointPadding: 0.05,
                    groupPadding: 0.05,
                    borderRadius: {
                        radius: 5,
                        where: 'all'
                    },
                    data: [
                        120, 85, 150, 60, 175, 110, 200, 95, 140, 70,
                        165, 130, 50, 185, 105, 155, 75, 190, 125
                    ]
                }]
            }
        }, {
            type: 'Highcharts',
            renderTo: 'donut-chart',
            chartOptions: {
                chart: {
                    type: 'pie',
                    backgroundColor: 'transparent',
                    events: glowEvents(
                        createGlowFilter(
                            'neonCyan',
                            '#08FEFF',
                            '#00E3CCFF', {
                                innerBlur: 1,
                                innerOpacity: 0.7,
                                outerBlur: 8,
                                outerOpacity: 0.7
                            }
                        )
                    )
                },
                colors: ['#D4EBFA', '#0D53A4FF'],
                title: false,
                credits: false,
                series: [{
                    dataLabels: {
                        enabled: false
                    },
                    innerSize: '85%',
                    borderWidth: 0.5,
                    borderColor: null,
                    borderRadius: 0,
                    slicedOffset: 0,
                    data: [70, 30]
                }]
            }
        }]
    });
})();
