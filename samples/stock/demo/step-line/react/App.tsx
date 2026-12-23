import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                This stock line chart represents the performance of a recurring
                investment over time. The blue step line represents the invested
                amount, in this case 200 EUR each 30 days. The purple line
                represents the actual portfolio value and compares it to the
                invested amount.
            </p>
        </figure>
    );
}
