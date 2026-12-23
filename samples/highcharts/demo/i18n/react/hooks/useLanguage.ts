import { useEffect, useState } from 'react';
import { Highcharts } from '@highcharts/react';

export function useLanguage(requestedLang?: string) {
    const [lang, setLang] = useState<string>();

    useEffect(() => {
        if (!requestedLang) {
            return;
        }
        let cancelled = false;
        const src = `https://code.highcharts.com/i18n/${requestedLang}.json`;

        fetch(src)
            .then(response => response.json())
            .then((langOptions: Highcharts.LangOptions) => {
                if (cancelled) {
                    return;
                }
                Highcharts.setOptions({
                    lang: langOptions
                });

                // As the lang object is global we need to fully re-render the
                // chart
                setLang(requestedLang);
            })
            .catch(error => console.error(error));

        return () => {
            cancelled = true;
        };
    }, [requestedLang]);

    return lang;
}
