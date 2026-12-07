import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Heatmap with over 8,500 points, visualizing hourly temperature
                in 2025. The blue colors indicate colder days, and the red
                colors indicate warmer days. Notice how we are able to find
                patterns in a large dataset using a compact heatmap, like when
                the Sun is up. This chart uses the Highcharts Boost module for
                enhanced performance.
            </p>
        </figure>
    );
}
