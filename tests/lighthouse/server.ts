/**
 * Lighthouse opens its own page and measures real requests, so the route
 * handlers of fixtures.ts don't apply.
 */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

import { buildSamplePage, contentTypes, resolveCodeFile } from '../fixtures';

const codeOrigin = 'https://code.highcharts.com/';

function toLocalCode(text: string): string {
    return text.replaceAll(codeOrigin, '/code/');
}

export interface SampleServer {
    origin: string;
    close(): Promise<void>;
}

export async function startSampleServer(): Promise<SampleServer> {
    const server = createServer((request, response) => {
        const { pathname } = new URL(request.url ?? '/', 'http://localhost');

        const respond = async (): Promise<void> => {
            if (pathname.startsWith('/code/')) {
                const file = resolveCodeFile(
                    codeOrigin + pathname.slice('/code/'.length)
                );
                const ext = extname(file);
                const body = await readFile(join(__dirname, '../..', file));

                response.writeHead(200, {
                    'Content-Type': contentTypes[ext] ??
                        'application/octet-stream'
                });
                response.end(
                    ext === '.css' ? toLocalCode(body.toString()) : body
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
            response.end(toLocalCode(page));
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
