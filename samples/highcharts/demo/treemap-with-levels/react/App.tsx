import './App.css';
import Chart from './Chart';

export default function App() {
    return (
        <figure className="highcharts-figure">
            <Chart />
            <p className="highcharts-description">
                This chart shows a tree map with a hierarchy, where the groups
                are labelled with a different text style from the child nodes,
                and the nodes are grouped together by color.
            </p>
        </figure>
    );
}
