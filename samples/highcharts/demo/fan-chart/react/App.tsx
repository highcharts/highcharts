import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                A fan chart of a theoretical net income prediction. In a fan
                chart, the observed past data shows as a line series to be
                joined with a series of estimated ranges growing around the main
                forecast values.
            </p>
        </figure>
    );
}
