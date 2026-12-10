import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Chart showing column comparisons with negative values. Column
                charts are commonly used to compare values, and remains one of
                the most popular and readable types of charts.
            </p>
        </figure>
    );
}
