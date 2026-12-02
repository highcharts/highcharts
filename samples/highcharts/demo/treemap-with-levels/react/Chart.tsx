import { Chart, Title, Subtitle, Tooltip } from '@highcharts/react';
import { TreemapSeries } from '@highcharts/react/series/Treemap';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { regions } from './data';

export default function TreemapWithLevelsChart() {
    return (
        <Chart>
            <Title align="left">Norwegian regions and counties by area</Title>
            <Subtitle align="left">
                Source:{' '}
                <a href="https://snl.no/Norge" target="_blank">
                    SNL
                </a>
            </Subtitle>
            <Tooltip
                pointFormat={
                    'The area of <b>{point.name}</b> is \
            <b>{point.value} km²</b>'
                }
            />
            <Exporting />
            <Accessibility />
            <TreemapSeries
                name="Norge"
                data={regions}
                options={{
                    allowTraversingTree: true,
                    alternateStartingDirection: true,
                    dataLabels: {
                        format: '{point.name}',
                        style: {
                            textOutline: 'none'
                        }
                    },
                    borderRadius: 3,
                    nodeSizeBy: 'leaf',
                    levels: [
                        {
                            level: 1,
                            layoutAlgorithm: 'sliceAndDice',
                            groupPadding: 3,
                            dataLabels: {
                                headers: true,
                                enabled: true,
                                style: {
                                    fontSize: '0.6em',
                                    fontWeight: 'normal',
                                    textTransform: 'uppercase',
                                    color: 'var(--highcharts-neutral-color-100, #000)'
                                }
                            },
                            borderWidth: 1,
                            colorByPoint: true
                        },
                        {
                            level: 2,
                            dataLabels: {
                                enabled: true,
                                inside: false
                            }
                        }
                    ]
                }}
            />
        </Chart>
    );
}
