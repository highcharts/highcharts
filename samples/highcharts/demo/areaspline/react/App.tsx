import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                This demo shows a smoothed area chart with an x-axis plot band
                highlighting an area of interest at the last two points. Plot
                bands and plot lines are commonly used to draw attention to
                certain areas or thresholds.
            </p>
        </figure>
    );
}
