import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                This demo shows a temperature heatmap in Highcharts Maps.
                Heatmaps are included in Highcharts Maps, so the separate
                Heatmap module does not need to be loaded.
            </p>
        </figure>
    );
}
