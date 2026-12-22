/**
 * Lighthouse opens its own page and measures real requests, so the route
 * handlers of fixtures.ts don't apply.
 */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

import { buildSamplePage, contentTypes, resolveCodeFile } from '../fixtures';

const codeOrigin = 'https://code.highcharts.com/';
const assetsOrigin = 'https://assets.highcharts.com/';

// The bundles, as on code.highcharts.com, not the modules with `@import` that
// fixtures.ts serves
const gridCssBundle = /^grid-(?:lite|pro)\/css\/(grid-(?:lite|pro)\.css)$/u;

// `assets/` has copies of the used assets, so that a CDN failure doesn't fail
// the audit
function toLocalUrls(text: string): string {
    return text
        .replaceAll(codeOrigin, '/code/')
        .replaceAll(assetsOrigin, '/assets/');
}

/** Local file for a path of the server, `undefined` for a sample page. */
function resolveFile(pathname: string): string | undefined {
    if (pathname.startsWith('/assets/')) {
        return join(__dirname, pathname);
    }

    if (pathname.startsWith('/code/')) {
        const path = pathname.slice('/code/'.length);
        const bundle = gridCssBundle.exec(path)?.[1];

        return join(
            __dirname,
            '../..',
            bundle ?
                join('code/grid/css', bundle) :
                resolveCodeFile(codeOrigin + path)
        );
    }
}

export interface SampleServer {
    origin: string;
    close(): Promise<void>;
}

export async function startSampleServer(): Promise<SampleServer> {
    const server = createServer((request, response) => {
        const { pathname } = new URL(request.url ?? '/', 'http://localhost');

        const respond = async (): Promise<void> => {
            const file = resolveFile(pathname);

            if (file) {
                const ext = extname(file);
                const body = await readFile(file);

                response.writeHead(200, {
                    'Content-Type': contentTypes[ext] ??
                        'application/octet-stream'
                });
                response.end(
                    ext === '.css' ? toLocalUrls(body.toString()) : body
                );
                return;
            }

            const page = await buildSamplePage(pathname);

            if (!page) {
                throw new Error(`Missing sample for ${pathname}`);
            }

            response.writeHead(200, {
                'Content-Type': 'text/html; charset=utf-8'
            });
            response.end(toLocalUrls(page));
        };

        respond().catch(() => {
            response.writeHead(404);
            response.end();
        });
    });

    await new Promise<void>(resolve => {
        server.listen(0, '127.0.0.1', resolve);
    });

    const address = server.address();

    if (!address || typeof address === 'string') {
        throw new Error('The Lighthouse server has no port');
    }

    return {
        origin: `http://127.0.0.1:${address.port}`,
        close: () => new Promise<void>((resolve, reject) => {
            server.close(error => (error ? reject(error) : resolve()));
            // Keep-alive connections of the browser would keep it open
            server.closeAllConnections();
        })
    };
}
