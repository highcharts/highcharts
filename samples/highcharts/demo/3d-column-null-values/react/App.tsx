import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Chart designed to show the difference between 0 and null in a 3D
                column chart. A null point represents missing data, while 0 is a
                valid value.
            </p>
        </figure>
    );
}
