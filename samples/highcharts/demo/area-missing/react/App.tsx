import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                An area chart showing a gap in the data. By default, Highcharts
                treats <code>null</code> values as missing data, and will allow
                for gaps in datasets.
            </p>
        </figure>
    );
}
