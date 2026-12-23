import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Demonstrating a dumbbell chart with a low and high value per
                point, using separate symbols for upper and lower markers.
            </p>
        </figure>
    );
}
