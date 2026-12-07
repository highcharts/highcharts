import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Sunburst charts are used to visualize hierarchical data in a
                circular shape. The inner elements are parent nodes, with child
                nodes distributed on the outer rings. Click on a parent node to
                drill down and inspect the tree in more detail.
            </p>
        </figure>
    );
}
