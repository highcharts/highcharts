import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <>
            <link
                rel="stylesheet"
                href="https://netdna.bootstrapcdn.com/font-awesome/4.7.0/css/font-awesome.css"
                precedence="default"
            />
            <figure className="highcharts-figure">
                <Chart />
                <p className="highcharts-description">
                    A chart showing multiple gauge series arcing around the
                    center point. Each gauge has a custom icon, and the tooltip
                    is positioned statically in the center.
                </p>
            </figure>
        </>
    );
}
