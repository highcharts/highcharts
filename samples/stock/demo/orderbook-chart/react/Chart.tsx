import { useEffect, useState } from 'react';
import {
    Chart,
    Title,
    Tooltip,
    XAxis,
    YAxis,
    Legend,
    PlotOptions
} from '@highcharts/react';
import { BarSeries } from '@highcharts/react/series/Bar';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { generateBidAndAskData } from './utils';

const initialData = generateBidAndAskData(10);

export default function OrderbookChart() {
    const [data, setData] = useState(initialData);
    const [running, setRunning] = useState(true);
    const [bidsData, asksData] = data;

    useEffect(() => {
        if (!running) {
            return;
        }
        const intervalId = setInterval(() => {
            setData(generateBidAndAskData(10));
        }, 200);
        return () => clearInterval(intervalId);
    }, [running]);

    return (
        <figure className="highcharts-figure">
            <Chart
                animation={{ duration: 200 }}
                backgroundColor="#23232f"
                options={{
                    chart: {
                        marginTop: 70
                    },
                    navigation: {
                        buttonOptions: {
                            theme: {
                                fill: 'none'
                            }
                        }
                    }
                }}
                containerProps={{ id: 'container' }}
            >
                <Title style={{ color: '#ffffff' }}>
                    Order book live chart
                </Title>
                <Tooltip
                    headerFormat="Price: <b>${point.point.price:,.1f}</b></br>"
                    pointFormat="{series.name}: <b>{point.y:,.0f}</b>"
                    shape="rect"
                    positioner={function (labelWidth, _, point) {
                        const chartCenter = this.chart.chartWidth / 2,
                            { plotX, plotY } = point,
                            negative = plotX < this.chart.yAxis[0].pos;

                        return {
                            x: negative
                                ? chartCenter - labelWidth - 10
                                : chartCenter + 10,
                            y: plotY
                        };
                    }}
                />
                <XAxis
                    reversed
                    visible={false}
                    accessibility={{ description: 'Bid orders' }}
                >
                    Market depth / price
                </XAxis>
                <XAxis
                    opposite
                    visible={false}
                    accessibility={{ description: 'Ask orders' }}
                >
                    Market depth / price
                </XAxis>
                <YAxis
                    offset={0}
                    visible
                    opposite
                    gridLineWidth={0}
                    tickAmount={1}
                    left="50%"
                    width="50%"
                    title={{ style: { visibility: 'hidden' } }}
                    min={0}
                    max={1200000}
                    labels={{
                        enabled: true,
                        format: '{#if isLast}Asks{/if}',
                        style: {
                            color: '#ffffff',
                            fontSize: 16,
                            fontWeight: 700
                        },
                        y: 10
                    }}
                >
                    Amount of ask orders
                </YAxis>
                <YAxis
                    offset={0}
                    visible
                    opposite
                    gridLineWidth={0}
                    tickAmount={2}
                    left="0%"
                    width="50%"
                    reversed
                    title={{ style: { visibility: 'hidden' } }}
                    min={0}
                    max={1200000}
                    labels={{
                        enabled: true,
                        format: `
                {#if (eq pos 0)}Price ($){/if}
                {#if isLast}Bids{/if}
            `,
                        style: {
                            color: '#ffffff',
                            fontSize: 16,
                            fontWeight: '700'
                        },
                        y: 10
                    }}
                >
                    Amount of bid orders
                </YAxis>
                <Legend enabled={false} />
                <PlotOptions
                    bar={{
                        animation: false,
                        pointPadding: 0,
                        groupPadding: 0,
                        dataLabels: {
                            enabled: true,
                            color: '#ffffff'
                        },
                        borderWidth: 0,
                        crisp: false
                    }}
                />
                <Exporting />
                <Accessibility
                    enabled={!running}
                    point={{
                        descriptionFormat:
                            'Price: {price:.1f}USD, ' + '{series.name}: {y}'
                    }}
                />
                <BarSeries
                    name="Asks"
                    color="#ce4548"
                    data={asksData}
                    options={{
                        dataLabels: [
                            {
                                align: 'right',
                                alignTo: 'plotEdges',
                                style: {
                                    fontSize: 14,
                                    textOutline: 'none'
                                },
                                format: '{point.y:,.0f}'
                            },
                            {
                                align: 'left',
                                inside: true,
                                style: {
                                    fontSize: 13,
                                    textOutline: 'none'
                                },
                                format: '{point.price:,.1f}'
                            }
                        ]
                    }}
                />
                <BarSeries
                    name="Bids"
                    color="#107db7"
                    data={bidsData}
                    options={{
                        dataLabels: [
                            {
                                align: 'left',
                                alignTo: 'plotEdges',
                                style: {
                                    fontSize: 14,
                                    textOutline: 'none'
                                },
                                format: '{point.y:,.0f}'
                            },
                            {
                                align: 'right',
                                inside: true,
                                style: {
                                    fontSize: 13,
                                    textOutline: 'none'
                                },
                                format: '{point.price:,.1f}'
                            }
                        ],
                        yAxis: 1
                    }}
                />
            </Chart>
            <button
                id="animation-toggle"
                className="highcharts-demo-button"
                onClick={() => setRunning(!running)}
            >
                {running ? 'Stop animation' : 'Start animation'}
            </button>
            <p className="highcharts-description">
                An order book chart is a chart visualization representing
                real-time bids and asks for a specific asset in a trading
                environment. This Highcharts demo showcases a dynamic order book
                chart, enabling users to visualize the depth of the market for
                any given asset. The chart is structured to display two main
                components: buy orders (bids) and sell orders (asks), each
                plotted on either side of a central price line, illustrating
                market depth and price levels at which trades can potentially
                occur.
            </p>
        </figure>
    );
}
