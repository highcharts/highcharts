import { useEffect, useState } from 'react';
import { Chart, Highcharts, XAxis } from '@highcharts/react';
import { ColumnSeries } from '@highcharts/react/series/Column';
import { Exporting } from '@highcharts/react/modules/Exporting';
import { Accessibility } from '@highcharts/react/modules/Accessibility';

import 'highcharts/es-modules/masters/modules/sonification.src.js';
import 'highcharts/es-modules/masters/i18n/zh-CN.src.js';

export default function I18nChart() {
    const [requestedLang, setRequestedLang] = useState<string>();
    const [lang, setLang] = useState<string>();

    useEffect(() => {
        if (!requestedLang) return;
        let cancelled = false;
        const src = `https://code.highcharts.com/i18n/${requestedLang}.json`;

        fetch(src)
            .then((response) => response.json())
            .then((langOptions: Highcharts.LangOptions) => {
                if (cancelled) return;
                Highcharts.setOptions({
                    lang: langOptions
                });

                // As the lang object is global we need to fully re-render the chart
                setLang(requestedLang);
            })
            .catch((error) => console.error(error));

        return () => {
            cancelled = true;
        };
    }, [requestedLang]);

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
                <Chart
                    key={lang}
                    containerProps={{
                        lang: !lang ? 'zh-CN' : lang === 'lang' ? 'en' : lang
                    }}
                    options={{
                        chart: {
                            zooming: {
                                type: 'x'
                            },
                            events: {
                                render: function () {
                                    setTimeout(() => this.hideLoading(), 1000);
                                }
                            }
                        }
                    }}
                    callback={function (this: Highcharts.Chart) {
                        this.showLoading();
                    }}
                >
                    <XAxis
                        type="datetime"
                        dateTimeLabelFormats={{
                            month: '%[BY]'
                        }}
                    />
                    <Exporting />
                    <Accessibility />
                    <ColumnSeries
                        data={[
                            ['2025-01-01', 1],
                            ['2025-02-01', 2],
                            ['2025-03-01', 3],
                            ['2025-04-01', 4],
                            ['2025-05-01', 5],
                            ['2025-06-01', 6],
                            ['2025-07-01', 7],
                            ['2025-08-01', 8],
                            ['2025-09-01', 9],
                            ['2025-10-01', 10],
                            ['2025-11-01', 11],
                            ['2025-12-01', 12]
                        ]}
                    />
                    <ColumnSeries
                        data={[
                            ['2025-01-01', 2],
                            ['2025-02-01', 1],
                            ['2025-03-01', 4],
                            ['2025-04-01', 5],
                            ['2025-05-01', 2],
                            ['2025-06-01', 1],
                            ['2025-07-01', 2],
                            ['2025-08-01', 5],
                            ['2025-09-01', 6],
                            ['2025-10-01', 7],
                            ['2025-11-01', 1],
                            ['2025-12-01', 2]
                        ]}
                    />
                </Chart>
            </figure>
        </>
    );
}
