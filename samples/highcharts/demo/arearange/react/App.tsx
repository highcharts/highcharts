import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Demonstrating an arearange chart with a low and high value per
                point. Area range charts are commonly used to visualize a range
                that changes over time.
            </p>
        </figure>
    );
}
