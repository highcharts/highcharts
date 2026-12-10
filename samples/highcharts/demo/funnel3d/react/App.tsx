import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Chart showing a 3D sales funnel. The 3D funnel is similar in
                functionality and use to the 2D funnel, with a different
                decorative rendering.
            </p>
        </figure>
    );
}
