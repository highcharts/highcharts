import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                Highcharts supports drawing pyramid charts in 3D as well as 2D.
                While the 2D version is typically easier to read, the 3D version
                is sometimes used for decorative effect.
            </p>
        </figure>
    );
}
