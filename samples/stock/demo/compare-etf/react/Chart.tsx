import { useEffect, useState } from 'react';
import { StockChart } from '@highcharts/react/Stock';
import {
    Title,
    Legend,
    XAxis,
    YAxis,
    PlotOptions,
    Tooltip
} from '@highcharts/react';
import { LineSeries } from '@highcharts/react/series/Line';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import type { EtfData } from './types';

const PERIOD_CAP = 22.1,
    PERIOD_BUFFER = 6.5;

export default function CompareEtfChart() {
    const [data, setData] = useState<EtfData | null>(null);

    useEffect(() => {
        let cancelled = false;

        fetch(
            'https://cdn.jsdelivr.net/gh/highcharts/highcharts@25f540deda/samples/data/etfs.json'
        )
            .then((response) => response.json())
            .then((result: EtfData) => {
                if (!cancelled) {
                    setData(result);
                }
            })
            .catch((error) => console.error(error));

        return () => {
            cancelled = true;
        };
    }, []);

    if (!data) {
        return null;
    }

    return (
        <StockChart
            options={{
                rangeSelector: {
                    enabled: false
                },
                navigator: {
                    enabled: false
                },
                scrollbar: {
                    enabled: false
                }
            }}
            containerProps={{ id: 'container' }}
        >
            <Title>Index vs buffer ETF comparison</Title>
            <Legend enabled verticalAlign="top" align="left" />
            <XAxis accessibility={{ description: 'Datetime axis' }} />
            <YAxis
                labels={{ format: '{#if (gt value 0)}+{/if}{value}%' }}
                opposite={false}
                plotLines={[
                    {
                        value: PERIOD_CAP,
                        width: 2,
                        color: 'rgba(152, 251, 152, 0.4)',
                        dashStyle: 'Dash',
                        label: {
                            align: 'left',
                            text: `OUTCOME PERIOD CAP: ${PERIOD_CAP}%`,
                            x: 0,
                            style: {
                                color: '#006666',
                                fontWeight: 'bold'
                            }
                        }
                    },
                    {
                        value: -PERIOD_BUFFER,
                        width: 2,
                        color: 'rgba(175, 238, 238, 0.6)',
                        dashStyle: 'Dash',
                        label: {
                            align: 'left',
                            verticalAlign: 'bottom',
                            text: `OUTCOME PERIOD BUFFER: ${PERIOD_BUFFER}%`,
                            x: 0,
                            y: 13,
                            style: {
                                color: '#007979',
                                fontWeight: 'bold'
                            }
                        }
                    },
                    {
                        value: 0,
                        width: 2,
                        dashStyle: 'ShortDot'
                    }
                ]}
                plotBands={[
                    {
                        from: 0,
                        to: PERIOD_CAP,
                        color: 'rgba(152, 251, 152, 0.4)'
                    },
                    {
                        from: 0,
                        to: -PERIOD_BUFFER,
                        color: 'rgba(175, 238, 238, 0.6)'
                    }
                ]}
            />
            <PlotOptions
                series={{
                    compare: 'percent',
                    showInNavigator: true
                }}
            />
            <Tooltip
                pointFormat={
                    '<span style="color:{point.color}">\u25CF</span> ' +
                    '{series.name}</br> <b>{point.y} EUR</b> ' +
                    '({point.change}%)<br/>'
                }
                valueDecimals={2}
                split={false}
                fixed
            />
            <Exporting />
            <Accessibility />
            <LineSeries
                name="iShares Core S&P 500 UCITS ETF"
                data={data.CSPX}
            />
            <LineSeries name="Example Buffer ETF" data={data.Other} />
        </StockChart>
    );
}
