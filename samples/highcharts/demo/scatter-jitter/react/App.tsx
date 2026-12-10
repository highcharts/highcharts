import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Scatter plots with jittering are used when individual points are
                so dense that visual inspection suffers. This chart displays
                experiment results with a random horizontal jittering to keep
                them apart.
            </p>
        </figure>
    );
}
