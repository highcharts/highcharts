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
        innerBlur = 1,
        outerBlur = 6,
        innerOpacity = 1,
        outerOpacity = 0.7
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
                    }, {
                        id: 'line-chart',
                        height: 200
                    }]
                }, {
                    cells: [{
                        id: 'misc-0'
                    }, {
                        id: 'misc-1'
                    }, {
                        id: 'misc-2'
                    }, {
                        id: 'misc-3'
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
                    backgroundColor: 'transparent'
                },
                title: false,
                legend: false,
                credits: false,
                xAxis: {
                    visible: false
                },
                yAxis: {
                    visible: false
                },
                tooltip: {
                    enabled: false
                },
                series: [{
                    // Outlined columns: no fill, only the border
                    color: 'transparent',
                    borderColor: '#E0FFF3',
                    borderWidth: 1,
                    // The base sits on the plot edge, so don't clip its border
                    clip: false,
                    states: {
                        hover: {
                            // Fill the hovered column solid with the line color
                            color: '#E0FFF3'
                        }
                    },
                    borderRadius: {
                        radius: 5,
                        where: 'all'
                    },
                    data: [20, 10, 30, 50]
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
                        createGlowFilter('neonPink', '#F1FDFE', '#F69FD8'),
                        createGlowFilter('neonBlue', '#F1FDFE', '#90C4FF'),
                        createGlowFilter('neonCyan', '#F1FDFE', '#00E3CCFF')
                    )
                },
                // Normal colors, the light hover colors are set per point
                colors: ['#FC41CF', '#8052F2', '#4BCACF'],
                title: false,
                credits: false,
                tooltip: {
                    enabled: false
                },
                series: [{
                    dataLabels: {
                        enabled: false
                    },
                    innerSize: '70%',
                    borderWidth: 0.5,
                    borderColor: null,
                    borderRadius: 0,
                    slicedOffset: 0,
                    states: {
                        // No default brightening or halo, the CSS glow on
                        // .highcharts-point-hover is the only hover effect
                        hover: {
                            brightness: 0,
                            halo: false
                        },
                        // Dim the other slices while one is hovered
                        inactive: {
                            opacity: 0.3
                        }
                    },
                    // Each slice turns to its light color while hovered,
                    // border included, since borderColor null follows fill
                    data: [
                        [20, '#FFDCF3FF'],
                        [10, '#CCE4FFFF'],
                        [30, '#DBFFFBFF']
                    ].map(([y, hoverColor]) => ({
                        y,
                        states: {
                            hover: {
                                color: hoverColor,
                                borderColor: hoverColor
                            }
                        }
                    }))
                }]
            }
        }, {
            type: 'Highcharts',
            renderTo: 'line-chart',
            chartOptions: {
                chart: {
                    styledMode: true,
                    type: 'spline',
                    events: glowEvents(
                        createGlowFilter('neon', '#E0FFF3', '#E0FFF3')
                    )
                },
                title: false,
                legend: false,
                credits: false,
                xAxis: {
                    visible: false
                },
                yAxis: {
                    visible: false
                },
                tooltip: {
                    enabled: false
                },
                series: [{
                    marker: {
                        enabled: false
                    },
                    data: [20, 10, 30, 50]
                }]
            }
        }]
    });
})();
