import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                This chart shows how packed bubble charts can be grouped by
                series, creating a hierarchy.
            </p>
        </figure>
    );
}
