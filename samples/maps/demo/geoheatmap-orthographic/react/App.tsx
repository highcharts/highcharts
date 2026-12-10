import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                This chart shows the density of cities in the world, plotted by
                their latitude and longitude. It uses the orthographic
                projection and <code>geoheatmap</code> series type, which
                creates a grid of tiles that correspond to the latitude and
                longitude of each data point. The value of the geoheatmap is
                represented by the color of each tile.
            </p>
        </figure>
    );
}
