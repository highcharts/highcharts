import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Chart showing a sales funnel. A funnel chart is often used to
                visualize data from stages of a process. Readers can quickly
                identify bottlenecks in the process by comparing the area size
                variation of each stage.
            </p>
        </figure>
    );
}
