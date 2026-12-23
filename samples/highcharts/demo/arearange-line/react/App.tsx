import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Chart demonstrating using arearange series in combination with
                line series. In this case, the arearange series are used to
                visualize the range within 2 standard deviations, while the line
                series shows the median height.
            </p>
        </figure>
    );
}
