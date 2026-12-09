import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                A Venn diagram illustrating the difference between an Euler
                diagram and a Venn diagram. Interact with the sections in the
                chart for more information.
            </p>
        </figure>
    );
}
