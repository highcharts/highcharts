import {
    Chart,
    Highcharts,
    Title,
    Tooltip,
    YAxis,
    PlotOptions
} from '@highcharts/react';
import { SolidGaugeSeries } from '@highcharts/react/series/SolidGauge';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import type { IconSeries } from './types';

/**
 * In the chart render event, add icons on top of the circular shapes
 */
function renderIcons(this: Highcharts.Chart) {
    this.series.forEach((series: IconSeries) => {
        if (!series.icon) {
            series.icon = this.renderer
                .text(
                    `<i class="fa fa-${series.options.custom!.icon}"></i>`,
                    0,
                    0,
                    true
                )
                .attr({
                    zIndex: 10
                })
                .css({
                    color: series.options.custom!.iconColor,
                    fontSize: '1.5em'
                })
                .add(this.series[2].group);
        }
        series.icon.attr({
            x: this.chartWidth / 2 - 15,
            y:
                this.plotHeight / 2 -
                series.points[0].shapeArgs!.innerR -
                (series.points[0].shapeArgs!.r -
                    series.points[0].shapeArgs!.innerR) /
                    2 +
                8
        });
    });
}

const trackColors = Highcharts.getOptions().colors!.map(
    (color) => `color-mix(in srgb, ${color} 30%, transparent)`
);

export default function GaugeMultipleKpiChart() {
    return (
        <Chart
            height="110%"
            options={{
                chart: {
                    events: {
                        render: renderIcons
                    }
                },
                pane: {
                    startAngle: 0,
                    endAngle: 360,
                    margin: 0,
                    background: [
                        {
                            // Track for Conversion
                            outerRadius: '100%',
                            innerRadius: '78%',
                            backgroundColor: trackColors[0],
                            borderWidth: 0
                        },
                        {
                            // Track for Engagement
                            outerRadius: '77%',
                            innerRadius: '56%',
                            backgroundColor: trackColors[1],
                            borderWidth: 0
                        },
                        {
                            // Track for Feedback
                            outerRadius: '55%',
                            innerRadius: '34%',
                            backgroundColor: trackColors[2],
                            borderWidth: 0
                        }
                    ]
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title
                style={{
                    fontSize: '24px'
                }}
            >
                Multiple KPI gauge
            </Title>
            <Tooltip
                backgroundColor="none"
                fixed
                position={{
                    align: 'center',
                    verticalAlign: 'middle'
                }}
                style={{
                    fontSize: '16px',
                    textAlign: 'center'
                }}
                valueSuffix="%"
            >
                <div data-hc-option="pointFormat">
                    {'{series.name}'}
                    <br />
                    <span
                        style={{
                            fontSize: '2em',
                            color: '{point.color}',
                            fontWeight: 'bold'
                        }}
                    >
                        {'{point.y}'}
                    </span>
                </div>
            </Tooltip>
            <YAxis min={0} max={100} lineWidth={0} tickPositions={[]} />
            <PlotOptions
                solidgauge={{
                    dataLabels: {
                        enabled: false
                    },
                    linecap: 'round',
                    stickyTracking: false,
                    rounded: true
                }}
            />
            <Exporting />
            <Accessibility />
            <SolidGaugeSeries
                name="Conversion"
                data={[
                    {
                        color: 'var(--highcharts-color-0, #7cb5ec)',
                        radius: '100%',
                        innerRadius: '78%',
                        y: 80
                    }
                ]}
                options={{
                    custom: {
                        icon: 'filter',
                        iconColor: '#303030'
                    }
                }}
            />
            <SolidGaugeSeries
                name="Engagement"
                data={[
                    {
                        color: 'var(--highcharts-color-1, #434348)',
                        radius: '77%',
                        innerRadius: '56%',
                        y: 65
                    }
                ]}
                options={{
                    custom: {
                        icon: 'comments-o',
                        iconColor: '#ffffff'
                    }
                }}
            />
            <SolidGaugeSeries
                name="Feedback"
                data={[
                    {
                        color: 'var(--highcharts-color-2, #90ed7d)',
                        radius: '55%',
                        innerRadius: '34%',
                        y: 50
                    }
                ]}
                options={{
                    custom: {
                        icon: 'commenting-o',
                        iconColor: '#303030'
                    }
                }}
            />
        </Chart>
    );
}
