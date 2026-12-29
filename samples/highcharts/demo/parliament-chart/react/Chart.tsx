import { Chart, Title, Subtitle, Legend } from '@highcharts/react';
import { ItemSeries } from '@highcharts/react/series/Item';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function ParliamentChart() {
    return (
        <Chart
            options={{
                responsive: {
                    rules: [
                        {
                            condition: {
                                maxWidth: 600
                            },
                            chartOptions: {
                                plotOptions: {
                                    series: {
                                        dataLabels: {
                                            distance: -30
                                        }
                                    }
                                }
                            }
                        }
                    ]
                }
            }}
        >
            <Title>Distribution of seats</Title>
            <Subtitle>
                Bundestag election 2021. Source:{' '}
                <a
                    href="https://www.bundeswahlleiter.de/en/bundeswahlleiter.html"
                    target="_blank"
                >
                    Bundeswahlleiter
                </a>{' '}
            </Subtitle>
            <Legend>
                {'{name} '}
                <span style={{ opacity: 0.4 }}>{'{y}'}</span>
            </Legend>
            <Exporting />
            <Accessibility />
            <ItemSeries
                name="Representatives"
                data={[
                    ['The Left', 39, '#CC0099', 'DIE LINKE'],
                    ['Social Democratic Party', 206, '#EE0011', 'SPD'],
                    ['Alliance 90/The Greens', 118, '#448833', 'GRÜNE'],
                    ['Free Democratic Party', 92, '#FFCC00', 'FDP'],
                    ['Christian Democratic Union', 152, '#000000', 'CDU'],
                    ['Christian Social Union in Bavaria', 45, '#3366CC', 'CSU'],
                    ['Alternative for Germany', 83, '#3399FF', 'AfD'],
                    ["South Schleswig Voters' Association", 1, '#000099', 'SSW']
                ]}
                options={{
                    keys: ['name', 'y', 'color', 'label'],
                    dataLabels: {
                        enabled: true,
                        format: '{point.label}',
                        style: {
                            textOutline: '3px contrast'
                        }
                    },
                    // Circular options
                    center: ['50%', '88%'],
                    size: '170%',
                    startAngle: -100,
                    endAngle: 100
                }}
            />
        </Chart>
    );
}
