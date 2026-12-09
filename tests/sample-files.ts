/**
 * Maps sample pages and `code.highcharts.com` URLs to files in the repository.
 * Shared by the route handlers in `fixtures.ts` and the Lighthouse server.
 */

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path/posix';

export const contentTypes: Record<string, string> = {
    '.js': 'application/javascript',
    '.json': 'application/json',
    '.css': 'text/css',
    '.csv': 'text/csv',
    '.svg': 'image/svg+xml'
};

/**
 * Returns the local file for a `code.highcharts.com` URL, relative to the
 * repository root, e.g. `code/grid/grid-lite.src.js`.
 */
export function resolveCodeFile(url: string): string {
    let relativePath = url.split('/code.highcharts.com/')[1]
        .replace(/^(stock|maps|gantt)\//u, '')
        // Locally both Grid products are built into the same folder
        .replace(/^grid-(lite|pro)\/(css\/)?/u, 'grid/');

    if (relativePath.endsWith('.js') && !relativePath.endsWith('.src.js')) {
        relativePath = relativePath.replace('.js', '.src.js');
    }

    let rootPath = 'code';

    // Both `gfx/…` and e.g. `dashboards/gfx/…` are served from `gfx/`
    const gfxIndex = relativePath.indexOf('gfx/');
    if (gfxIndex >= 0) {
        rootPath = '';
        relativePath = relativePath.slice(gfxIndex);
    }

    if (rootPath === 'code') {
        const datagridMatch = relativePath.match(
            /^(?<prefix>dashboards|datagrid|grid)\/(?<tail>.*datagrid.*)$/u
        );

        if (datagridMatch?.groups) {
            const { prefix: currentPrefix, tail } = datagridMatch.groups;
            const tailCandidates = [tail];

            if (tail.includes('datagrid')) {
                for (const replacement of [
                    tail.replace(/datagrid/gu, 'grid-pro'),
                    tail.replace(/datagrid/gu, 'grid-lite'),
                    tail.replace(/datagrid/gu, 'grid')
                ]) {
                    if (!tailCandidates.includes(replacement)) {
                        tailCandidates.push(replacement);
                    }
                }
            }

            const prefixCandidates = [
                currentPrefix,
                'grid',
                'datagrid',
                'dashboards'
            ].filter((prefix, index, array) => array.indexOf(prefix) === index);

            let resolved: string | undefined;

            outer: for (const prefix of prefixCandidates) {
                for (const candidateTail of tailCandidates) {
                    const candidateRelativePath = join(prefix, candidateTail);
                    const candidatePath = join(
                        __dirname,
                        '..',
                        rootPath,
                        candidateRelativePath
                    );

                    if (existsSync(candidatePath)) {
                        resolved = candidateRelativePath;
                        break outer;
                    }
                }
            }

            if (resolved) {
                relativePath = resolved;
            }
        }
    }

    let resolvedRelativePath = relativePath;
    let resolvedRootPath = rootPath;

    if (
        rootPath === 'code' &&
        relativePath.startsWith('dashboards/css/') &&
        relativePath.endsWith('.css')
    ) {
        const cssTail = relativePath.replace(/^dashboards\/css\//u, '');
        const dashboardsGridCss = join('css', 'grid', cssTail);
        const dashboardsGridCssPath = join(
            __dirname,
            '..',
            dashboardsGridCss
        );

        if (existsSync(dashboardsGridCssPath)) {
            resolvedRootPath = '';
            resolvedRelativePath = dashboardsGridCss;
        }
    }

    if (
        rootPath === 'code' &&
        relativePath.startsWith('grid/') &&
        relativePath.endsWith('.css')
    ) {
        const cssTail = relativePath.replace(/^grid\//u, '');
        const gridModulesCss = join('grid', 'css', 'modules', cssTail);
        const gridModulesCssPath = join(
            __dirname,
            '..',
            rootPath,
            gridModulesCss
        );

        if (existsSync(gridModulesCssPath)) {
            resolvedRelativePath = gridModulesCss;
        } else {
            const gridCssCandidate = join('grid', 'css', cssTail);
            const gridCssPath = join(
                __dirname,
                '..',
                rootPath,
                gridCssCandidate
            );

            if (existsSync(gridCssPath)) {
                resolvedRelativePath = gridCssCandidate;
            } else {
                const sourceGridCss = join('css', 'grid', cssTail);
                const sourceGridCssPath = join(
                    __dirname,
                    '..',
                    sourceGridCss
                );

                if (existsSync(sourceGridCssPath)) {
                    resolvedRootPath = '';
                    resolvedRelativePath = sourceGridCss;
                }
            }
        }
    }

    if (
        rootPath === 'code' &&
        relativePath.startsWith('css/') &&
        relativePath.endsWith('.css')
    ) {
        const cssTail = relativePath.replace(/^css\//u, '');
        const dashboardsGridCss = join('css', 'grid', cssTail);
        const dashboardsGridCssPath = join(
            __dirname,
            '..',
            dashboardsGridCss
        );

        if (existsSync(dashboardsGridCssPath)) {
            resolvedRootPath = '';
            resolvedRelativePath = dashboardsGridCss;
        }
    }

    return join(resolvedRootPath, resolvedRelativePath);
}

/**
 * Builds the page of a sample in `samples/`, like the sample view of
 * highcharts-utils. Returns `undefined` when the sample has no `demo.html`.
 *
 * @param pathname
 * The sample path, e.g. `/dashboards/demo/minimal`.
 */
export async function buildSamplePage(
    pathname: string
): Promise<string | undefined> {
    const sampleDir = join(__dirname, '..', 'samples', pathname);
    const read = (file: string) => readFile(join(sampleDir, file), 'utf8')
        .catch(() => '');

    const html = await read('demo.html');

    if (!html) {
        return;
    }

    return `<!DOCTYPE html>
<meta charset="utf-8">
<style>${await read('demo.css')}</style>
<div id="demo-content">${html}</div>
<script>${await read('demo.js')}</script>`;
}
