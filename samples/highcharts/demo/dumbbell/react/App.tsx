import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Dumbbell charts are variants of columnrange charts, where a low
                and a high value is given for each data point. The points are
                visualized as markers with a line between them, resembling a
                dumbbell.
            </p>
        </figure>
    );
}
