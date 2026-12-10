import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <>
            {/* Flag sprites service provided by Martijn Lafeber,
                https://github.com/lafeber/world-flags-sprite/blob/master/LICENSE */}
            <link
                rel="stylesheet"
                href="https://cdn.jsdelivr.net/gh/lafeber/world-flags-sprite/stylesheets/flags16-both.css"
                precedence="default"
            />
            <figure className="highcharts-figure">
                <Chart />
                <p className="highcharts-description">
                    A polar bar chart is similar to a bar chart, but the y-axis
                    is circular. In this demo we see the total Winter Olympics
                    medals earned for the top 5 countries.
                </p>
            </figure>
        </>
    );
}
