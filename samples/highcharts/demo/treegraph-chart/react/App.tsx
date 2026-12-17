import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                The treegraph series can be used to render phylogenetic trees, a
                typical visualization of genetics and related tree structures.
            </p>
        </figure>
    );
}
