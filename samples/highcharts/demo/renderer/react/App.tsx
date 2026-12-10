import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Highcharts can be used as a rendering layer that abstracts SVG,
                and adds sophisticated support for text handling and more. This
                example shows how Highcharts can be used to draw a custom flow
                chart.
            </p>
        </figure>
    );
}
