import { JSDOM } from 'jsdom';

export function requestsSonification(html = '', resources: string[] = []) {
    function isSonificationScript(src: string): boolean {
        const url = URL.parse(src, 'http://localhost/');
        return !!url && (url.protocol === 'http:' || url.protocol === 'https:') &&
            /\/modules\/sonification(?:\.src)?\.js$/.test(url.pathname);
    }

    if (resources.some(isSonificationScript)) {
        return true;
    }
    const dom = JSDOM as { fragment(html: string): DocumentFragment };
    const scripts = dom.fragment(html).querySelectorAll('script[src]');
    return Array.from(scripts).some(script =>
        isSonificationScript(script.getAttribute('src') ?? '')
    );
}
