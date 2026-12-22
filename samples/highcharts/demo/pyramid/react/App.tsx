import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Pyramid charts are related to funnel charts, and show a
                hierarchical structure that has a progressive order, such as a
                sales process.
            </p>
        </figure>
    );
}
