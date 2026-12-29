import { Chart, Title, Tooltip } from '@highcharts/react';
import { OrganizationSeries } from '@highcharts/react/series/Organization';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';
import { links, nodes } from './data';

export default function OrganizationChart() {
    return (
        <Chart height={600} inverted containerProps={{ id: 'container' }}>
            <Title>Organization chart</Title>
            <Tooltip outside useHTML={false} />
            <Exporting allowHTML sourceWidth={800} sourceHeight={600} />
            <Accessibility
                point={{
                    descriptionFormat:
                        '{add index 1}. {toNode.name}' +
                        '{#if (ne toNode.name toNode.id)}, {toNode.id}{/if}, ' +
                        'reports to {fromNode.id}'
                }}
            />
            <OrganizationSeries
                name="Acme Corp"
                color="#007ad0"
                data={links}
                options={{
                    levels: [
                        {
                            level: 0,
                            color: 'silver',
                            dataLabels: {
                                color: 'black'
                            }
                        },
                        {
                            level: 1,
                            color: 'silver',
                            dataLabels: {
                                color: 'black'
                            }
                        },
                        {
                            level: 2,
                            color: '#980104'
                        },
                        {
                            level: 4,
                            color: '#359154'
                        }
                    ],
                    nodes,
                    colorByPoint: false,
                    dataLabels: {
                        color: 'white'
                    },
                    borderColor: 'var(--highcharts-background-color, white)',
                    nodeWidth: 'auto'
                }}
            />
        </Chart>
    );
}
