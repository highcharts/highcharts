import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Chart showing representatives in the German Parliament. The
                chart is using the <code>item</code> series type with a semi
                circle layout. Item charts create a number of items
                corresponding to the value of each data point.
            </p>
        </figure>
    );
}
