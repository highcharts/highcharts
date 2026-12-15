import { useState } from 'react';
import './App.css';
import Chart from './Chart';

export default function App() {
    const [requestedLang, setRequestedLang] = useState<string>();

    return (
        <>
            <div id="lang-select-wrapper">
                <label htmlFor="lang-select">Select language:</label>{' '}
                <select
                    id="lang-select"
                    onChange={(event) => {
                        const value = event.target.value;
                        setRequestedLang(value === 'default' ? 'lang' : value);
                    }}
                >
                    <option value="zh-CN">Chinese</option>
                    <option value="default">English</option>
                    <option value="fr-FR">French</option>
                    <option value="nb-NO">Norwegian Bokmål</option>
                </select>
            </div>
            <figure className="highcharts-figure">
                <Chart requestedLang={requestedLang} />
            </figure>
        </>
    );
}
