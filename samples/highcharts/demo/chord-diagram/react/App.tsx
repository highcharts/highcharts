import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                This chart uses the <strong>dependency wheel</strong> series
                with <strong>bidirectional link data</strong> (
                <code>weight</code> and <code>weightTo</code>) to create a chord
                diagram. Each ribbon connects two countries: its width at the{' '}
                <em>from</em> node is the export volume (<code>weight</code>),
                and its width at the <em>to</em> node is the return flow in the
                opposite direction (<code>weightTo</code>). Compare this with
                the <strong>dependency wheel</strong> demo, where links only
                define <code>weight</code> — ribbons keep the same thickness on
                both ends, which suits one-way flows. Here, the data are
                illustrative cross-border electricity trades (GWh);{' '}
                <strong>Norway</strong> is highlighted in the colour palette.
            </p>
        </figure>
    );
}
