/**
 * This is a complicated demo of Highcharts Maps, not intended to get you up to
 * speed quickly, but to show off some basic maps and features in one single
 * place. For the basic demo, check out
 * https://www.highcharts.com/demo/maps/tooltip instead.
 *
 */

// Background of the dark mode. The other palette colors are blended from it,
// and the demo CSS uses them through the CSS variables.
Highcharts.setOptions({
    palette: {
        dark: {
            backgroundColor: '#1e1e1e'
        }
    }
});

// Get all HTML elements
const demoContainer = document.getElementById('demo-container'),
    mapSearch = document.getElementById('map-search'),
    input = document.getElementById('map-search-input'),
    toggleButton = document.getElementById('map-search-toggle'),
    listbox = document.getElementById('map-listbox'),
    thumbnailBox = document.getElementById('map-thumbnails'),
    emptyMessage = document.getElementById('map-search-empty'),
    searchStatus = document.getElementById('map-search-status'),
    prevMapButton = document.getElementById('prev-map-btn'),
    nextMapButton = document.getElementById('next-map-btn'),
    dataLabelsCheckbox = document.getElementById('datalabels-checkbox'),
    viewAs = document.getElementById('view-as'),
    viewAsButton = document.getElementById('view-as-button'),
    viewAsMenu = document.getElementById('view-as-menu'),
    cleanDemoLink = document.getElementById('clean-demo-link'),
    svgLink = document.getElementById('svg-link'),
    geojsonLink = document.getElementById('geojson-link'),
    topojsonLink = document.getElementById('topojson-link'),
    javascriptLink = document.getElementById('javascript-link');

// Base path to maps
const baseMapPath = 'https://code.highcharts.com/mapdata/',
    mapKeys = {}, // Map name => map key, like custom/world
    mapNames = [], // Map names in list order, used by Prev and Next
    mapsToSkip = /(Eckert III|Robinson) projection/,
    // Readable names for the groups in the map index
    groupNames = {
        Custom: 'World and regions'
    },
    // Hand-picked maps shown on top of the list
    suggestedMaps = [{
        label: 'World map',
        name: 'World, medium resolution',
        // Crops the small islands at the far left and right
        thumbnailZoom: 0.3
    }, {
        label: 'Europe',
        name: 'Europe'
    }, {
        label: 'United States of America',
        name: 'United States of America'
    }];

// Fake demo data that only spreads the areas over the color range, so the
// values are not shown
function getData(mapData) {
    return mapData.objects.default.geometries.map((g, i) => ({
        key: g.properties['hc-key'],
        drilldown: g.properties['hc-key'],
        value: i
    }));
}

// Loaded maps by map key, shared by the thumbnails and the chart
const loadedMaps = {};

function loadMap(mapKey) {
    if (!loadedMaps[mapKey]) {
        loadedMaps[mapKey] = fetch(`${baseMapPath}${mapKey}.topo.json`)
            .then(response => response.json())
            .catch(e => {
                // Try again next time
                delete loadedMaps[mapKey];
                throw e;
            });
    }
    return loadedMaps[mapKey];
}

// From 0 to the highest value, so that every map uses the full gradient
function getColorAxisRange(data) {
    return {
        min: 0,
        // The values grow, so the last one is the highest. A map with one
        // area still needs a range.
        max: Math.max(data[data.length - 1].value, 1)
    };
}

// The space between the map and the border when the whole map is shown. The
// chart has no spacing, so the map can fill the box when zoomed in.
const mapPadding = 10;

// recommendMapView keeps the padding of the previous map when the new map has
// none
function resetMapPadding(chart) {
    chart.mapView.update({ padding: mapPadding }, false);
}

// Without animation, so that the new map gets its colors at once
function updateColorAxis(chart, data) {
    chart.colorAxis[0].update(getColorAxisRange(data), false);
    chart.redraw(false);
}

let currentMapName,
    // All maps, or the suggested maps when picked from that group
    mapOrder = mapNames,
    activeOption,
    optionCount = 0;

// Build the grouped list of maps
const listGroups = [];

function addListGroup(label, maps, suggested) {
    const group = document.createElement('div'),
        heading = document.createElement('div'),
        options = maps.map(map => {
            const option = document.createElement('div');
            option.id = `map-option-${optionCount++}`;
            option.className = 'map-option';
            option.textContent = map.label;
            option.dataset.name = map.name;
            if (suggested) {
                option.dataset.suggested = 'true';
            }
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', 'false');
            return option;
        });

    heading.id = `map-group-${listGroups.length}`;
    heading.className = 'map-group-label';
    heading.textContent = label;
    heading.setAttribute('role', 'presentation');

    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', heading.id);
    group.append(heading, ...options);
    listbox.append(group);

    listGroups.push({ element: group, options, suggested });
}

const indexGroups = [];

for (const [groupName, maps] of Object.entries(Highcharts.mapDataIndex)) {
    if (groupName !== 'version') {
        const groupMaps = [];
        for (const [indexName, path] of Object.entries(maps)) {
            // Remove unwanted text from the display name
            const name = indexName.replace(', Miller projection', '');
            if (!mapsToSkip.test(name)) {
                mapKeys[name] = path.slice(0, -3);
                mapNames.push(name);
                groupMaps.push({ label: name, name });
            }
        }
        indexGroups.push([groupNames[groupName] || groupName, groupMaps]);
    }
}

// Leave out suggested maps that are missing from the map index
const availableSuggestedMaps = suggestedMaps.filter(map => mapKeys[map.name]),
    suggestedNames = availableSuggestedMaps.map(map => map.name);

// The same for every way of loading a map
function getSeriesOptions(mapName, mapKey, mapData, order = mapNames) {
    return {
        mapData,
        data: getData(mapData),
        name: mapName,
        custom: {
            mapName,
            mapKey,
            // Short codes in the labels for maps of countries, like the
            // world or Europe, and for the US
            shortLabels: (
                mapKey === 'countries/us/us-all' ||
                mapData.objects.default.geometries.some(
                    g => g.properties['iso-a2']
                )
            ),
            // Used to restore the order after drilling up
            suggested: order === suggestedNames
        }
    };
}

addListGroup('Suggested', availableSuggestedMaps, true);
indexGroups.forEach(([label, maps]) => addListGroup(label, maps));

input.placeholder = `Search ${mapNames.length} maps`;

// Thumbnails of the suggested maps, as quick picks. Each one is a small static
// map chart.
const thumbnails = availableSuggestedMaps.map(map => {
    const button = document.createElement('button'),
        preview = document.createElement('span'),
        label = document.createElement('span');

    preview.className = 'map-thumbnail-chart';
    preview.setAttribute('aria-hidden', 'true');
    label.textContent = map.label;

    button.type = 'button';
    button.className = 'map-thumbnail';
    button.dataset.name = map.name;
    button.append(preview, label);
    thumbnailBox.append(button);

    loadMap(mapKeys[map.name])
        .then(mapData => Highcharts.mapChart(preview, {
            accessibility: {
                enabled: false
            },
            chart: {
                animation: false,
                backgroundColor: 'transparent',
                spacing: [0, 0, 0, 0],
                events: {
                    load() {
                        if (map.thumbnailZoom) {
                            this.mapView.zoomBy(map.thumbnailZoom);
                        }
                    }
                }
            },
            colorAxis: {
                minColor: 'var(--map-thumbnail-min-color)',
                maxColor: 'var(--map-thumbnail-max-color)',
                min: 0,
                // End at the highest value, so that every map uses the full
                // color range
                endOnTick: false
            },
            credits: {
                enabled: false
            },
            legend: {
                enabled: false
            },
            series: [{
                data: getData(mapData),
                mapData,
                joinBy: ['hc-key', 'key'],
                borderColor: 'var(--map-border-color)',
                borderWidth: 0.2,
                enableMouseTracking: false
            }],
            title: {
                text: null
            },
            tooltip: {
                enabled: false
            }
        }))
        .catch(e => console.log('Error', e));

    return button;
});

// The search field shows the name of the current map
function showCurrentMapName() {
    input.value = currentMapName;
    input.setSelectionRange(0, 0);
    input.scrollLeft = 0;
}

function fillInfo(mapName, mapKey, order = mapNames) {
    const path = baseMapPath + mapKey;

    svgLink.href = `${path}.svg`;
    geojsonLink.href = `${path}.geo.json`;
    topojsonLink.href = `${path}.topo.json`;
    javascriptLink.href = `${path}.js`;
    cleanDemoLink.href = `https://jsfiddle.net/gh/get/jquery/1.11.0/highcharts/highcharts/tree/master/samples/mapdata/${mapKey}`;

    currentMapName = mapName;
    mapOrder = order;
    showCurrentMapName();

    // Mark the current map in the group that the order comes from
    listGroups.forEach(group => group.options.forEach(option => {
        option.classList.toggle(
            'current',
            option.dataset.name === mapName &&
                !!option.dataset.suggested === (order === suggestedNames)
        );
    }));
    thumbnails.forEach(thumbnail => {
        if (thumbnail.dataset.name === mapName) {
            thumbnail.setAttribute('aria-current', 'true');
        } else {
            thumbnail.removeAttribute('aria-current');
        }
    });
}

// Bottom of the visible area: the window, or a parent that cuts off content
function getVisibleBottom(element) {
    let bottom = window.innerHeight;
    let parent = element.parentElement;
    while (parent) {
        if (getComputedStyle(parent).overflowY !== 'visible') {
            bottom = Math.min(bottom, parent.getBoundingClientRect().bottom);
        }
        parent = parent.parentElement;
    }
    return bottom;
}

// "View demo as" menu button
const menuItems = [...viewAsMenu.querySelectorAll('[role="menuitem"]')];

function openMenu(focusLast) {
    viewAsMenu.hidden = false;
    viewAsButton.setAttribute('aria-expanded', 'true');

    // Open upwards only when there is no room below and more room above
    const bottom = getVisibleBottom(viewAs),
        button = viewAsButton.getBoundingClientRect();

    viewAs.classList.remove('open-up');
    if (
        viewAsMenu.getBoundingClientRect().bottom > bottom &&
        button.top > bottom - button.bottom
    ) {
        viewAs.classList.add('open-up');
    }

    menuItems[focusLast ? menuItems.length - 1 : 0].focus();
}

function closeMenu(focusButton) {
    viewAsMenu.hidden = true;
    viewAsButton.setAttribute('aria-expanded', 'false');
    if (focusButton) {
        viewAsButton.focus();
    }
}

viewAsButton.addEventListener('click', () => {
    if (viewAsMenu.hidden) {
        openMenu();
    } else {
        closeMenu();
    }
});

viewAsButton.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        openMenu(e.key === 'ArrowUp');
    }
});

viewAsMenu.addEventListener('keydown', e => {
    const index = menuItems.indexOf(document.activeElement),
        count = menuItems.length,
        focusItem = i => menuItems[(i + count) % count].focus();

    switch (e.key) {
    case 'ArrowDown':
        e.preventDefault();
        focusItem(index + 1);
        break;
    case 'ArrowUp':
        e.preventDefault();
        focusItem(index - 1);
        break;
    case 'Home':
        e.preventDefault();
        focusItem(0);
        break;
    case 'End':
        e.preventDefault();
        focusItem(count - 1);
        break;
    case 'Escape':
        e.preventDefault();
        closeMenu(true);
        break;
    case 'Tab':
        closeMenu();
        break;
    default:
    }
});

// Close the menu after following a link or when clicking outside it
viewAsMenu.addEventListener('click', e => {
    if (e.target.closest('[role="menuitem"]')) {
        closeMenu();
    }
});

document.addEventListener('pointerdown', e => {
    if (!viewAsMenu.hidden && !viewAs.contains(e.target)) {
        closeMenu();
    }
});

function resetDrilldown(chart) {
    // Reset drilldown functionalities
    if (chart.breadcrumbs && chart.breadcrumbs.elementList[0]) {
        chart.breadcrumbs.destroy();
        delete chart.breadcrumbs;
        delete chart.drilldown;
        delete chart.drilldownLevels;
    }
}

// Map search, a combobox that filters the list while typing
function isOpen() {
    return input.getAttribute('aria-expanded') === 'true';
}

function getVisibleOptions() {
    return listGroups
        .filter(group => !group.element.hidden)
        .flatMap(group => group.options.filter(option => !option.hidden));
}

function filterOptions(text) {
    const query = text.trim().toLowerCase();
    let count = 0;

    listGroups.forEach(group => {
        let groupCount = 0;
        group.options.forEach(option => {
            // Suggested maps are only shown in the full list
            const match = query ?
                !group.suggested &&
                    option.textContent.toLowerCase().includes(query) :
                true;
            option.hidden = !match;
            if (match) {
                groupCount++;
            }
        });
        group.element.hidden = !groupCount;
        if (!group.suggested) {
            count += groupCount;
        }
    });

    listbox.hidden = !count;
    emptyMessage.hidden = !!count;
    searchStatus.textContent = query ?
        `${count} map${count === 1 ? '' : 's'} found` :
        '';
}

function setActiveOption(option) {
    if (activeOption) {
        activeOption.classList.remove('active');
        activeOption.setAttribute('aria-selected', 'false');
    }
    activeOption = option;

    if (option) {
        option.classList.add('active');
        option.setAttribute('aria-selected', 'true');
        input.setAttribute('aria-activedescendant', option.id);

        // Scroll the option into view, with its group label if it is the
        // first option in the group
        const target = option.previousElementSibling.matches(
                '.map-group-label'
            ) ? option.parentElement : option,
            top = target.offsetTop,
            bottom = option.offsetTop + option.offsetHeight;

        if (top < listbox.scrollTop) {
            listbox.scrollTop = top;
        } else if (bottom > listbox.scrollTop + listbox.clientHeight) {
            listbox.scrollTop = bottom - listbox.clientHeight;
        }
    } else {
        input.removeAttribute('aria-activedescendant');
    }
}

function getCurrentOption() {
    return getVisibleOptions().find(
        option => option.classList.contains('current')
    );
}

function openList(showAll) {
    if (showAll) {
        filterOptions('');
    }

    // Fit the list in the visible area
    listbox.style.maxHeight = Math.max(
        120,
        Math.min(
            320,
            getVisibleBottom(listbox) - listbox.getBoundingClientRect().top - 8
        )
    ) + 'px';

    if (showAll) {
        // Show the current map in the middle of the list
        const current = getCurrentOption();
        listbox.scrollTop = current ?
            current.offsetTop -
                (listbox.clientHeight - current.offsetHeight) / 2 :
            0;
    }
    setActiveOption(null);
    mapSearch.classList.add('open');
    input.setAttribute('aria-expanded', 'true');
    toggleButton.setAttribute('aria-expanded', 'true');
}

function closeList() {
    setActiveOption(null);
    listbox.hidden = true;
    emptyMessage.hidden = true;
    searchStatus.textContent = '';
    mapSearch.classList.remove('open');
    input.setAttribute('aria-expanded', 'false');
    toggleButton.setAttribute('aria-expanded', 'false');

    // Show the current map name again if the search was abandoned
    showCurrentMapName();
}

function moveActiveOption(step) {
    const options = getVisibleOptions(),
        // Without an active option, step from the current map
        index = options.indexOf(activeOption || getCurrentOption());

    if (options.length) {
        setActiveOption(
            index < 0 ?
                options[step > 0 ? 0 : options.length - 1] :
                options[(index + step + options.length) % options.length]
        );
    }
}

// Initial creation of the chart
(async () => {
    const initialMapName = 'World, medium resolution',
        initialMapKey = mapKeys[initialMapName],
        initialOrder = suggestedNames.includes(initialMapName) ?
            suggestedNames :
            mapNames;

    let mapData;
    try {
        mapData = await loadMap(initialMapKey);
    } catch {
        document.getElementById('container').textContent = 'Map not found';
        return;
    }

    fillInfo(initialMapName, initialMapKey, initialOrder);

    // On point click, look for a detailed map to drill into
    const drilldown = async function (e) {
        const pointName = e.point.name,
            mapName = mapKeys[pointName] ?
                pointName :
                mapNames.find(name => name.startsWith(pointName));

        if (!e.seriesOptions && mapName) {
            const chart = this,
                mapKey = mapKeys[mapName];

            chart.showLoading('Loading...');

            let topology;
            try {
                topology = await loadMap(mapKey);
            } catch {
                chart.showLoading('Map not found');
                setTimeout(() => chart.hideLoading(), 1000);
                return;
            }

            fillInfo(mapName, mapKey);
            chart.hideLoading();
            resetMapPadding(chart);
            chart.addSeriesAsDrilldown(e.point, {
                ...getSeriesOptions(mapName, mapKey, topology),
                name: pointName
            });

            // Update the color axis and credits in afterDrilldown. The
            // chart is not ready yet.
        }
    };

    // On drill up, reset to the top-level map view
    const afterDrillUp = function (e) {
        // Before the recommended map view is applied
        resetMapPadding(this);

        const {
            mapName,
            mapKey,
            suggested
        } = e.seriesOptions.custom;
        if (mapName && mapKey) {
            fillInfo(mapName, mapKey, suggested ? suggestedNames : mapNames);
        }
        // The drilled series is still in the chart
        updateColorAxis(this, e.seriesOptions.data);
        this.credits.update();
    };

    const series = getSeriesOptions(
        initialMapName,
        initialMapKey,
        mapData,
        initialOrder
    );

    const chart = Highcharts.mapChart('container', {
        accessibility: {
            // The description is in the side box, not right after the chart
            linkedDescription: '#demo-description',
            point: {
                // Only the name, as the values are fake
                valueDescriptionFormat: '{xDescription}.'
            },
            series: {
                descriptionFormat: '{series.name}, map with ' +
                    '{series.points.length} areas.',
                pointDescriptionEnabledThreshold: 50
            }
        },

        chart: {
            spacing: [0, 0, 0, 0],
            events: {
                drilldown,
                afterDrillUp,
                afterDrilldown: function () {
                    updateColorAxis(this, this.series[0].options.data);
                    this.credits.update();
                }
            }
        },

        colorAxis: {
            stops: [
                [0, 'var(--map-min-color)'],
                [0.5, 'var(--map-mid-color)'],
                [1, 'var(--map-max-color)']
            ],
            ...getColorAxisRange(series.data),
            startOnTick: false,
            endOnTick: false
        },

        // The default position is in the bottom spacing, which the chart
        // doesn't have
        credits: {
            position: {
                x: -mapPadding,
                y: -5
            }
        },

        drilldown: {
            // Over the map, like the zoom buttons, so the map isn't cut off
            // below them. Next to the zoom buttons, which are 28px wide with
            // the padding.
            breadcrumbs: {
                floating: true,
                position: {
                    x: mapPadding + 36,
                    y: mapPadding
                }
            },
            activeDataLabelStyle: {
                color: 'var(--highcharts-neutral-color-100)',
                fontWeight: 'normal',
                textDecoration: 'none'
            }
        },

        mapNavigation: {
            enabled: true,
            buttonOptions: {
                alignTo: 'spacingBox',
                width: 12,
                height: 12,
                padding: 8,
                x: mapPadding,
                style: {
                    color: 'var(--highcharts-neutral-color-80)'
                },
                // The outline of both buttons is drawn in demo.css
                theme: {
                    r: 8,
                    'stroke-width': 0
                }
            },
            // The zoom out button is 28px below the zoom in button
            buttons: {
                zoomIn: {
                    y: mapPadding
                },
                zoomOut: {
                    y: mapPadding + 28
                }
            }
        },

        mapView: {
            padding: mapPadding
        },

        // The data is fake, so the color axis has no legend
        legend: {
            enabled: false
        },

        plotOptions: {
            map: {
                joinBy: ['hc-key', 'key'],
                borderColor: 'var(--map-border-color)',
                dataLabels: {
                    enabled: dataLabelsCheckbox.checked,
                    // A light box in light mode and a dark box in dark mode,
                    // the same on every area color
                    backgroundColor: 'var(--map-label-background)',
                    borderRadius: 3,
                    padding: [1, 4],
                    style: {
                        fontSize: '0.7em',
                        textOutline: 'none'
                    },
                    formatter: function () {
                        return this.series.options.custom.shortLabels ?
                            (
                                this.point.properties &&
                                this.point.properties['hc-a2']
                            ) :
                            this.point.name;
                    }
                }
            }
        },

        series: [series],

        title: {
            text: null
        },

        // Only the area name, as the values are fake
        tooltip: {
            headerFormat: '',
            pointFormat: '{point.name}'
        },

        responsive: {
            rules: [{
                condition: {
                    // The same breakpoint as the container query in demo.css
                    callback() {
                        return demoContainer.clientWidth <= 768;
                    }
                },
                chartOptions: {
                    // The zoom buttons move down, so the breadcrumbs can
                    // start at the left edge
                    drilldown: {
                        breadcrumbs: {
                            position: {
                                x: mapPadding
                            }
                        }
                    },
                    mapNavigation: {
                        buttonOptions: {
                            verticalAlign: 'bottom'
                        },
                        buttons: {
                            zoomIn: {
                                y: -mapPadding
                            },
                            zoomOut: {
                                y: 28 - mapPadding
                            }
                        }
                    }
                }
            }]
        }
    });

    // Used to ignore responses of maps that are no longer requested, when
    // switching quickly with Prev and Next
    let updateRequest = 0;

    async function updateChart(mapName, order) {
        const mapKey = mapKeys[mapName],
            request = ++updateRequest;

        chart.showLoading('Loading...');

        fillInfo(mapName, mapKey, order);

        let mapData;
        try {
            mapData = await loadMap(mapKey);
        } catch {
            if (request === updateRequest) {
                chart.showLoading('Map not found');
            }
            return;
        }

        if (request !== updateRequest) {
            return;
        }

        const seriesOptions = getSeriesOptions(mapName, mapKey, mapData, order);

        // Before the series is replaced, as recommendMapView redraws with
        // animation, which would move the new map in from the old view
        resetMapPadding(chart);
        chart.mapView.recommendMapView(chart, [mapData], true);

        // Series.update would merge the new map data into the old
        chart.series[0].remove(false);
        chart.addSeries({ ...seriesOptions, animation: false }, false);
        chart.colorAxis[0].update(
            getColorAxisRange(seriesOptions.data),
            false
        );

        // The whole new map, also after zooming in on the previous one
        chart.mapView.fitToBounds(void 0, void 0, true, false);

        chart.hideLoading();
        chart.credits.update();
    }

    function selectMap(mapName, order) {
        closeList();

        // Load the map directly. Drilldown, with its breadcrumbs, is only used
        // when clicking an area on the map.
        if (mapKeys[mapName] && mapName !== currentMapName) {
            resetDrilldown(chart);
            updateChart(mapName, order);
        } else if (mapName === currentMapName && order !== mapOrder) {
            // Same map from the other group, only the order changes
            fillInfo(mapName, mapKeys[mapName], order);
        }
    }

    function getOrder(option) {
        return option.dataset.suggested ? suggestedNames : mapNames;
    }

    // Switch to the previous or next map in the current order
    function stepMap(step) {
        const index = mapOrder.indexOf(currentMapName),
            count = mapOrder.length;

        resetDrilldown(chart);
        updateChart(mapOrder[
            index < 0 ?
                (step > 0 ? 0 : count - 1) :
                (index + step + count) % count
        ], mapOrder);
    }

    // Map search events
    input.addEventListener('click', function () {
        if (!isOpen()) {
            openList(true);
            this.select();
        }
    });

    input.addEventListener('input', function () {
        filterOptions(this.value);
        openList(false);

        // Pressing Enter picks the best match: the exact name, a name that
        // starts with the query, or the first match
        const query = this.value.trim().toLowerCase();
        if (query) {
            const options = getVisibleOptions(),
                text = option => option.textContent.toLowerCase();

            setActiveOption(
                options.find(option => text(option) === query) ||
                options.find(option => text(option).startsWith(query)) ||
                options[0]
            );
        }
    });

    input.addEventListener('keydown', function (e) {
        switch (e.key) {
        case 'ArrowDown':
        case 'ArrowUp':
            e.preventDefault();
            if (!isOpen()) {
                openList(true);
            }
            if (!e.altKey) {
                moveActiveOption(e.key === 'ArrowDown' ? 1 : -1);
            }
            break;
        case 'Enter':
            if (isOpen() && activeOption) {
                e.preventDefault();
                selectMap(
                    activeOption.dataset.name,
                    getOrder(activeOption)
                );
            }
            break;
        case 'Escape':
            if (isOpen()) {
                e.preventDefault();
                closeList();
                this.select();
            }
            break;
        default:
        }
    });

    // Keep focus in the input while using the mouse in the list
    [toggleButton, listbox, emptyMessage].forEach(element => {
        element.addEventListener('mousedown', e => e.preventDefault());
    });

    toggleButton.addEventListener('click', function () {
        if (isOpen()) {
            closeList();
        } else {
            openList(true);
            input.focus();
            input.select();
        }
    });

    listbox.addEventListener('click', function (e) {
        const option = e.target.closest('[role="option"]');
        if (option) {
            selectMap(option.dataset.name, getOrder(option));
        }
    });

    thumbnailBox.addEventListener('click', function (e) {
        const thumbnail = e.target.closest('.map-thumbnail');
        if (thumbnail) {
            // The quick picks are suggested maps
            selectMap(thumbnail.dataset.name, suggestedNames);
        }
    });

    mapSearch.addEventListener('focusout', function (e) {
        if (isOpen() && !this.contains(e.relatedTarget)) {
            closeList();
        }
    });

    // Toggle data labels
    dataLabelsCheckbox.addEventListener('click', function () {
        chart.update({
            plotOptions: {
                map: {
                    dataLabels: {
                        enabled: this.checked
                    }
                }
            }
        });
    });

    prevMapButton.addEventListener('click', () => stepMap(-1));
    nextMapButton.addEventListener('click', () => stepMap(1));
})();
