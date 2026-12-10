import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Bar chart showing Andorran population distribution by using a
                mirrored horizontal column chart with stacking and two x-axes.
            </p>
        </figure>
    );
}
