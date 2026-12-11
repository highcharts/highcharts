import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                A violin plot showing the height distribution of female athletes
                at the 2024 Olympics across seven sports. The plot features a
                density shape for each sport, overlaid with statistical markers
                indicating the minimum, first quartile, median, third quartile,
                and maximum heights. The demo also includes the math required to
                calculate the density shapes and the five-number summary from
                the raw data.
            </p>
        </figure>
    );
}
