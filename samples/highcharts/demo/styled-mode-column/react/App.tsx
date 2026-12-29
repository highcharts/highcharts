import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Charts can be styled using CSS, allowing designers and
                developers to more easily collaborate on chart configuration.
                This example shows how the base Highcharts styling is imported
                using CSS, and modified without the need for Javascript.
            </p>
        </figure>
    );
}
