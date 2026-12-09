import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Chart showing an example of a parallel coordinate plot in a
                polar chart. This type of visualization is commonly used to show
                multivariate data, and can help analyze large datasets to find
                patterns and correlations.
            </p>
        </figure>
    );
}
