import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Demonstrates a simple organization chart with nodes in a hanging
                layout.
            </p>
        </figure>
    );
}
