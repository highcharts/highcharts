import { Chart, Tooltip, Title } from '@highcharts/react';
import { VennSeries } from '@highcharts/react/series/Venn';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

export default function VennDiagramChart() {
    return (
        <Chart containerProps={{ id: 'container' }}>
            <Tooltip
                useHTML={false}
                headerFormat={`<span style="color:{point.color}">\u2022</span>
                <span style="font-size: 14px"> {point.point.name}</span><br/>`}
                pointFormat={`{point.custom.longDescription}
                <br><span style="font-size: 10px">Source: Wikipedia</span>`}
            />
            <Title align="left">
                Relationship between Euler and Venn diagrams
            </Title>
            <Exporting />
            <Accessibility
                point={{
                    valueDescriptionFormat:
                        '{point.name}: {point.custom.longDescription}.'
                }}
            />
            <VennSeries
                data={[
                    {
                        sets: ['A'],
                        value: 4,
                        name: 'Euler diagrams',
                        custom: {
                            longDescription: `An Euler diagram is a diagrammatic means of
                    representing sets and their relationships. Unlike Venn
                    diagrams, which show all possible relations between
                    different sets, the Euler diagram shows only the existing
                    relationships.`
                        }
                    },
                    {
                        sets: ['B'],
                        value: 4,
                        name: 'Venn diagrams',
                        custom: {
                            longDescription: `In Venn diagrams the curves are overlapped in
                    every possible way, showing all possible relations
                    between the sets. Unlike the Euler diagram, Venn diagrams
                    can show impossible, non-existent, or theoretical
                    relationships.`
                        }
                    },
                    {
                        sets: ['A', 'B'],
                        value: 1,
                        name: 'Venn diagrams that are also Euler diagrams',
                        custom: {
                            longDescription: `In some cases, when all existing relationships
                    describe all possible relationships, the Euler diagram
                    will be identical to the Venn diagram.`
                        }
                    }
                ]}
            />
        </Chart>
    );
}
