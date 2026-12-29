import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Organization charts are a common case of hierarchical network
                charts, where the parent/child relationships between nodes are
                visualized. Highcharts includes a dedicated organization chart
                type that streamlines the process of creating these types of
                visualizations.
            </p>
        </figure>
    );
}
