import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Chart showing use of the <code>polygon</code> series type to
                plot height and weight data using a set of coordinates.
            </p>
        </figure>
    );
}
