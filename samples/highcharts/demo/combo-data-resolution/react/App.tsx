import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Chart showing a combination of a column and a line chart across
                time, each series representing a shared dataset but at different
                resolutions.
            </p>
        </figure>
    );
}
