QUnit.test('Independent packed bubble charts (#24134)', function (assert) {
    const options = {
        chart: { type: 'packedbubble', width: 400, height: 300 },
        plotOptions: {
            packedbubble: {
                layoutAlgorithm: {
                    enableSimulation: false,
                    maxIterations: 100,
                    splitSeries: true
                }
            }
        },
        series: [{ data: [1, 2] }, { data: [3, 4] }]
    };
    const first = Highcharts.chart('container', options);
    const positions = () => first.series.map(({ parentNode }) =>
        [parentNode.plotX, parentNode.plotY]
    );
    const before = positions();
    const otherContainer = document.createElement('div');
    document.body.appendChild(otherContainer);
    const second = Highcharts.chart(otherContainer, options);

    assert.deepEqual(
        positions(),
        before,
        'Creating a second chart should leave the first chart in place.'
    );

    second.destroy();
    otherContainer.remove();
});

QUnit.test('Packed Bubble layouts operations', function (assert) {
    let chart = Highcharts.chart('container', {
        chart: {
            type: 'packedbubble',
            height: '100%'
        },
        plotOptions: {
            packedbubble: {
                useSimulation: false,
                dataLabels: {
                    enabled: true
                }
            }
        },
        series: [{
            data: [7]
        }]
    });

    assert.notEqual(
        chart.series[0].dataLabelsGroup.opacity,
        0,
        `Series data labels groups is visible from the start, at init of the
        chart #19663.`
    );

    chart = Highcharts.chart('container', {
        chart: {
            type: 'packedbubble',
            height: '100%'
        },
        title: false,
        plotOptions: {
            packedbubble: {
                layoutAlgorithm: {
                    enableSimulation: false,
                    splitSeries: true
                },
                dataLabels: {
                    enabled: false
                }
            }
        },
        series: [
            {
                parentNode: {
                    allowPointSelect: true
                },
                data: []
            },
            {
                parentNode: {
                    allowPointSelect: true
                },
                data: []
            },
            {
                data: []
            },
            {
                data: []
            }
        ]
    });
    const removedParent = chart.series[2].parentNode;
    chart.series[2].remove();
    assert.notOk(
        chart.allParentNodes.includes(removedParent),
        'Removing a series should release its parent node from the layout.'
    );
    function compareCollections(collections, collection) {
        var equal = true;
        collections.forEach(function (c) {
            if (equal) {
                equal = c.series.length === collection.length;
            }
        });
        return equal;
    }
    assert.strictEqual(
        compareCollections(chart.graphLayoutsLookup, chart.series),
        true,
        'Series is removed from layout.series collection.'
    );
    const controller = new TestController(chart);
    controller.triggerEvent(
        'mouseover',
        chart.series[0].parentNode.plotX + chart.plotLeft,
        chart.series[0].parentNode.plotY + chart.plotTop,
        { shiftKey: false },
        false
    );
    controller.click(
        chart.series[0].parentNode.plotX + chart.plotLeft,
        chart.series[0].parentNode.plotY + chart.plotTop,
        { shiftKey: false },
        false
    );
    assert.ok(
        chart.series[0].parentNode.selected,
        'It should be possible to select a parent node that has enabled ' +
        'parentNode.allowPointSelect property'
    );
    controller.triggerEvent(
        'mouseover',
        chart.series[2].parentNode.plotX + chart.plotLeft,
        chart.series[2].parentNode.plotY + chart.plotTop,
        { shiftKey: false },
        false
    );
    controller.click(
        chart.series[2].parentNode.plotX + chart.plotLeft,
        chart.series[2].parentNode.plotY + chart.plotTop,
        { shiftKey: false },
        false
    );
    assert.notOk(
        chart.series[2].parentNode.selected,
        'It shouldn\'t be possible to select a parent that has not enabled ' +
        'parentNode.allowPointSelect property.'
    );
    controller.triggerEvent(
        'mouseover',
        chart.series[0].parentNode.plotX + chart.plotLeft,
        chart.series[0].parentNode.plotY + chart.plotTop,
        { shiftKey: false },
        false
    );
    controller.click(
        chart.series[0].parentNode.plotX + chart.plotLeft,
        chart.series[0].parentNode.plotY + chart.plotTop,
        { shiftKey: false },
        false
    );
    controller.triggerEvent(
        'mouseover',
        chart.series[1].parentNode.plotX + chart.plotLeft,
        chart.series[1].parentNode.plotY + chart.plotTop,
        { shiftKey: false },
        false
    );
    controller.click(
        chart.series[1].parentNode.plotX + chart.plotLeft,
        chart.series[1].parentNode.plotY + chart.plotTop,
        { shiftKey: false },
        false
    );
    assert.strictEqual(
        chart.getSelectedParentNodes().length,
        1,
        'It shouldn\'t be possible to select more than one parent node ' +
        'without using key modifier.'
    );
    controller.triggerEvent(
        'mouseover',
        chart.series[0].parentNode.plotX + chart.plotLeft,
        chart.series[0].parentNode.plotY + chart.plotTop,
        { shiftKey: false },
        false
    );
    controller.click(
        chart.series[0].parentNode.plotX + chart.plotLeft,
        chart.series[0].parentNode.plotY + chart.plotTop,
        { shiftKey: true },
        false
    );
    assert.strictEqual(
        chart.getSelectedParentNodes().length,
        2,
        'It should be possible to select more than one parent node using key ' +
        'modifier.'
    );
    controller.triggerEvent(
        'mouseover',
        chart.series[0].parentNode.plotX + chart.plotLeft,
        chart.series[0].parentNode.plotY + chart.plotTop,
        { shiftKey: false },
        false
    );
    controller.click(
        chart.series[0].parentNode.plotX + chart.plotLeft,
        chart.series[0].parentNode.plotY + chart.plotTop,
        { shiftKey: false },
        false
    );
    assert.strictEqual(
        chart.getSelectedParentNodes().length,
        0,
        'After clicking on the selected parent, all selected parents should ' +
        'be deselected.'
    );

    chart.update({
        plotOptions: {
            packedBubble: {
                layoutAlgorithm: {
                    gravitationalConstant: 0.05,
                    seriesInteraction: true,
                    dragBetweenSeries: true,
                    parentNodeLimit: false,
                    splitSeries: true,
                    enableSimulation: false
                },
                dataLabels: {
                    enabled: true,
                    format: '{point.name}',
                    style: {
                        color: 'black',
                        textOutline: 'none',
                        fontWeight: 'normal'
                    }
                }
            }
        },
        series: [
            {
                data: [5, 9, 2, 7, 4],
                layoutAlgorithm: {
                    splitSeries: true
                }
            },
            {
                data: [3, 12, 3, 5, 7, 8],
                layoutAlgorithm: {
                    splitSeries: false
                }
            }
        ]
    });

    assert.deepEqual(
        chart.series[0].parentNode !== undefined,
        true,
        'Series should have parentNode'
    );

    assert.deepEqual(
        chart.series[1].parentNode === undefined,
        true,
        'Series should lack parentNode'
    );
});

QUnit.test('Packed Bubble parent node dragging, #25421', function (assert) {
    if (!window.requestAnimationFrame) {
        assert.ok(true, 'Skipped: requestAnimationFrame unavailable.');
        return;
    }

    const done = assert.async();

    const chart = Highcharts.chart('container', {
        chart: {
            type: 'packedbubble'
        },
        plotOptions: {
            packedbubble: {
                layoutAlgorithm: {
                    enableSimulation: true,
                    splitSeries: true
                }
            }
        },
        series: [{
            data: []
        }, {
            data: [1, 2, 3]
        }]
    });

    const series = chart.series[0],
        unbind = Highcharts.addEvent(series, 'afterSimulation', () => {
            unbind();
            drag();
        });

    function drag() {
        const dragController = new TestController(chart),
            { parentNode, parentNodeRadius } = series,
            startX = parentNode.plotX,
            dx = startX < chart.plotWidth / 2 ? 20 : -20,
            x = startX + chart.plotLeft,
            y = parentNode.plotY + chart.plotTop;

        dragController.triggerEvent('mouseover', x, y);
        dragController.mouseDown(x, y);
        dragController.mouseMove(x + dx, y);
        dragController.mouseMove(x + 2 * dx, y);

        requestAnimationFrame(() => {
            assert.close(
                parentNode.graphic.attr('x') + parentNodeRadius,
                startX + 2 * dx,
                1,
                'Dragged parent node graphic should follow the mouse, #25421.'
            );
            assert.close(
                parentNode.graphic.attr('x') + parentNodeRadius,
                parentNode.plotX,
                1,
                'Dragged parent node graphic should follow its position, ' +
                '#25421.'
            );
            dragController.mouseUp(x + 2 * dx, y);
            done();
        });
    }
});
