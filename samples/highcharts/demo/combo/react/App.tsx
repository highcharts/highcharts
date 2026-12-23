import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Chart showing how different series types can be combined in a
                single chart. The chart is using a set of column series,
                overlaid by a line and a pie series. The line is illustrating
                the column averages, while the pie is illustrating the column
                totals.
            </p>
        </figure>
    );
}
