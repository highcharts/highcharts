import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Chart showing grouped and stacked 3D columns. These features are
                available both for 2D and 3D column charts.
            </p>
        </figure>
    );
}
