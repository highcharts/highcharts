function createGlowFilter(name, lightColor, ambientColor, options = {}) {
    const {
        innerBlur = 2,
        outerBlur = 10,
        innerOpacity = 1,
        outerOpacity = 1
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

function glowEvents(...filters) {
    return {
        load() {
            filters.forEach(filter => this.renderer.definition(filter));
        }
    };
}

const speedLimit = 150;

const board = Dashboards.board('container', {
    components: [{
        renderTo: 'kpi-00',
        type: 'KPI',
        title: 'Speed',
        value: 0,
        valueFormat: '{value} km/h',
        threshold: speedLimit,
        // Same color below and above the limit, matching the gauge arc
        thresholdColors: ['#D4EBFA', '#D4EBFA'],
        chartOptions: {
            chart: {
                type: 'solidgauge',
                // The value changes every frame, so draw it directly instead
                // of animating towards each new value
                animation: false,
                events: glowEvents(
                    createGlowFilter(
                        'neonBlue',
                        '#D4EBFA',
                        '#3336FFFF', {
                            innerBlur: 4,
                            outerBlur: 25,
                            outerOpacity: 0.5
                        }
                    )
                )
            },
            pane: {
                startAngle: -150,
                endAngle: 150,
                innerSize: '90%',
                borderRadius: '50%',
                // No pane backgrounds, so only the value arc is drawn
                background: []
            },
            yAxis: {
                min: 0,
                max: 300,
                // Solid gauges take their color from the axis, not the series
                minColor: '#D4EBFA',
                maxColor: '#D4EBFA'
            },
            series: [{
                dataLabels: {
                    enabled: false
                },
                animation: {
                    duration: 900
                },
                data: [{}]
            }]
        }
    }],
    gui: {
        layouts: [{
            id: 'layout-1',
            rows: [{
                cells: [{
                    id: 'kpi-00'
                }]
            }]
        }]
    }
});

// Hold W to accelerate, release it to slow down
const maxSpeed = 300,
    maxAcceleration = 70, // km/h per second, at full throttle
    maxDeceleration = 45, // km/h per second, after letting go for a while
    throttleJerk = 50, // How fast the acceleration builds up, per second
    releaseJerk = 35; // How fast braking builds up after letting go

let speed = 0,
    acceleration = 0, // Current rate of speed change, negative when slowing
    shownSpeed = 0,
    throttle = false,
    lastTime;

document.addEventListener('keydown', e => {
    if (e.key === 'w' || e.key === 'W') {
        throttle = true;
    }
});

document.addEventListener('keyup', e => {
    if (e.key === 'w' || e.key === 'W') {
        throttle = false;
    }
});

// Don't keep accelerating if the key is released outside the window
window.addEventListener('blur', () => {
    throttle = false;
});

/*
 * Runs once per frame. The speed change is scaled by the real time since the
 * last frame, so it is smooth and independent of the frame rate.
 */
function updateSpeed(time) {
    // Seconds since the last frame, capped so a background tab doesn't jump
    const dt = lastTime === void 0 ?
        0 :
        Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;

    // Ease the acceleration towards its target instead of jumping to it, so
    // the car takes a moment to pick up, and slows down more and more after
    // the throttle is released
    const target = throttle ? maxAcceleration : -maxDeceleration,
        jerk = throttle ? throttleJerk : releaseJerk,
        maxChange = jerk * dt;

    acceleration += Math.max(
        -maxChange,
        Math.min(maxChange, target - acceleration)
    );

    // Drag: less pull left near top speed
    const drag = acceleration > 0 ?
        1 - 0.8 * Math.pow(speed / maxSpeed, 2) :
        1;

    speed += acceleration * drag * dt;

    // Stop at the ends of the range, without stored-up acceleration
    if (speed >= maxSpeed) {
        speed = maxSpeed;
        acceleration = Math.min(acceleration, 0);
    } else if (speed <= 0) {
        speed = 0;
        acceleration = Math.max(acceleration, 0);
    }

    // Only re-render the KPI when the displayed value changes
    const rounded = Math.round(speed);
    if (rounded !== shownSpeed) {
        shownSpeed = rounded;
        board.mountedComponents[0].component.update({
            value: rounded
        });
    }

    requestAnimationFrame(updateSpeed);
}

requestAnimationFrame(updateSpeed);
