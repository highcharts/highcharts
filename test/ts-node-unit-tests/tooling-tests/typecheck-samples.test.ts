import { deepStrictEqual, doesNotMatch, match, throws } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import {
    copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareDemos } from '../../../tools/compare-typescript.js';
import {
    resolveTsgoBinary,
    resolveTypeScript,
    typecheckSamples
} from '../../../tools/gulptasks/typecheck-samples.js';

const products = ['highcharts', 'stock', 'maps', 'gantt'];

function withFixture(
    run: (root: string) => void,
    options: { declarations?: boolean } = {}
): void {
    const root = mkdtempSync(join(tmpdir(), 'typecheck-samples-'));
    const previousDirectory = process.cwd();

    try {
        mkdirSync(join(root, 'samples'), { recursive: true });
        mkdirSync(join(root, 'code'), { recursive: true });

        if (options.declarations !== false) {
            writeFileSync(join(root, 'code/highcharts.d.ts'), `
                export = Highcharts;
                export as namespace Highcharts;
                declare namespace Highcharts {
                    interface ChartOptions {
                        value: number;
                    }
                    function chart(
                        container: string,
                        options: ChartOptions
                    ): void;
                }
            `);
        }

        writeFileSync(join(root, 'samples/tsglobal.d.ts'),
            "import '../code/highcharts';\n");
        copyFileSync(join(__dirname, '../../../samples/tsconfig.json'),
            join(root, 'samples/tsconfig.json'));

        for (const product of products) {
            const directory = join(root, 'samples', product, 'demo');
            mkdirSync(directory, { recursive: true });
            copyFileSync(
                join(__dirname, `../../../samples/tsconfig.${product}.json`),
                join(root, `samples/tsconfig.${product}.json`)
            );
            writeFileSync(join(root, 'samples', product, `${product}.d.ts`),
                `declare const ${product}Sample: '${product}';\n`);
            writeFileSync(join(directory, 'demo.ts'), `
                declare namespace Highcharts {
                    interface ChartOptions {
                        custom?: string;
                    }
                }
                const product: typeof ${product}Sample = '${product}';
                Highcharts.chart('container', { value: 1, custom: 'works' });
            `);
        }

        process.chdir(root);
        run(root);
    } finally {
        process.chdir(previousDirectory);
        rmSync(root, { recursive: true, force: true });
    }
}

function findEmittedFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const file = join(directory, entry.name);
        if (entry.isDirectory()) {
            return findEmittedFiles(file);
        }
        return /\.(?:js|js\.map|tsbuildinfo)$/i.test(entry.name) ? [file] : [];
    });
}

test('resolves a tsgo binary from the configured environment override', () => {
    const root = mkdtempSync(join(tmpdir(), 'typecheck-samples-tsgo-'));
    const previous = process.env.HIGHCHARTS_TYPECHECK_TSGO;
    const binaryPath = join(root, 'tsgo-stub');

    try {
        writeFileSync(binaryPath, '#!/bin/sh\nexit 0\n');
        process.env.HIGHCHARTS_TYPECHECK_TSGO = binaryPath;
        deepStrictEqual(resolveTsgoBinary(), {
            name: 'tsgo',
            binary: process.execPath,
            args: [binaryPath]
        });
    } finally {
        if (previous === undefined) {
            delete process.env.HIGHCHARTS_TYPECHECK_TSGO;
        } else {
            process.env.HIGHCHARTS_TYPECHECK_TSGO = previous;
        }
        rmSync(root, { recursive: true, force: true });
    }
});

test('uses the standard TypeScript API for config parsing when tsgo is not available', () => {
    const actual = require('typescript');
    const previous = process.env.HIGHCHARTS_TYPECHECK_TSGO;

    try {
        delete process.env.HIGHCHARTS_TYPECHECK_TSGO;
        deepStrictEqual(resolveTypeScript(), actual);
    } finally {
        if (previous === undefined) {
            delete process.env.HIGHCHARTS_TYPECHECK_TSGO;
        } else {
            process.env.HIGHCHARTS_TYPECHECK_TSGO = previous;
        }
    }
});

test('uses the product configs and declarations for all four products', () => {
    withFixture(() => {
        for (const product of products) {
            typecheckSamples({ path: `samples/${product}/demo/demo.ts` });
        }
    });
});

test('comparison pins preview and rejects a missing candidate despite a local override', () => {
    withFixture(root => {
        const previous = process.env.HIGHCHARTS_TYPECHECK_TSGO;
        const override = join(root, 'local compiler.cjs');
        writeFileSync(override, 'process.exitCode = 1;');
        try {
            process.env.HIGHCHARTS_TYPECHECK_TSGO = override;
            const tsgo = resolveTsgoBinary({});
            typecheckSamples({
                batch: true,
                path: 'samples/maps/demo/demo.ts'
            }, { tsgo });
            deepStrictEqual(
                compareDemos(join(root, 'missing launcher')),
                ['candidate']
            );
            deepStrictEqual(process.env.HIGHCHARTS_TYPECHECK_TSGO, override);
        } finally {
            if (previous === undefined) {
                delete process.env.HIGHCHARTS_TYPECHECK_TSGO;
            } else {
                process.env.HIGHCHARTS_TYPECHECK_TSGO = previous;
            }
        }
    });
});

test('cancelling the comparison stops the installer and removes the RC directory', {
    // Windows uses the npm CLI bundled with Node instead of a PATH executable.
    skip: process.platform === 'win32'
}, async context => {
    const root = mkdtempSync(join(tmpdir(), 'comparison-cancel-'));
    context.after(() => rmSync(root, { recursive: true, force: true }));
    writeFileSync(join(root, 'npm'), `#!/usr/bin/env node
        console.log('Installer ready', process.cwd());
        setTimeout(() => console.log('Installer finished'), 10000);
    `, { mode: 0o755 });

    const comparison = spawn(process.execPath, [
        require.resolve('../../../tools/compare-typescript.js'), '--smoke'
    ], {
        env: { ...process.env, PATH: root + ':' + process.env.PATH, TMPDIR: root },
        timeout: 15000,
        killSignal: 'SIGKILL'
    });
    let output = '';
    comparison.stdout.on('data', chunk => {
        output += chunk;
        if (!comparison.killed && output.includes('Installer ready')) {
            comparison.kill('SIGTERM');
        }
    });
    const [status, signal] = await once(comparison, 'close');
    match(output, /Installer ready .*Highcharts TS comparison /);
    doesNotMatch(output, /Installer finished/);
    deepStrictEqual([status, signal], [143, null]);
    deepStrictEqual(readdirSync(root), ['npm']);
});

test('a candidate-only diagnostic fails comparison and leaves normal demos working', context => {
    withFixture(root => {
        const launcher = join(root, 'candidate compiler.cjs');
        writeFileSync(launcher, `
            if (process.env.HIGHCHARTS_TYPECHECK_TSGO === __filename) {
                throw new Error('Candidate leaked into the environment');
            }
            console.log('demo.ts(1,1): error TS2322: candidate only');
            process.exitCode = 2;
        `);
        const output = context.mock.method(console, 'log', () => {});
        deepStrictEqual(compareDemos(launcher), ['candidate']);
        const diagnostics = output.mock.calls.map(
            call => call.arguments.join(' ')
        ).join('\n');
        doesNotMatch(diagnostics, /Candidate leaked/);
        match(diagnostics, /TS2322.*candidate only/);
        typecheckSamples();
        deepStrictEqual(findEmittedFiles(root), []);
    });
});

test('uses inherited compilerOptions from extended tsconfig files without converting lib names', () => {
    withFixture(root => {
        const directory = join(root, 'samples/highcharts/demo/nested');
        mkdirSync(directory, { recursive: true });
        writeFileSync(join(directory, 'tsconfig.json'), JSON.stringify({
            extends: '../../../tsconfig.json',
            files: ['../../../tsglobal.d.ts', 'demo.ts']
        }, null, 2));
        writeFileSync(join(directory, 'demo.ts'), `
            declare namespace Highcharts {
                interface ChartOptions {
                    custom?: string;
                }
            }
            Highcharts.chart('container', { value: 1, custom: 'works' });
        `);

        typecheckSamples({ path: 'samples/highcharts/demo/nested/demo.ts' });
    });
});

test('preserves inherited exact and wildcard paths in local sample configs', () => {
    withFixture(root => {
        const directory = join(root, 'samples/highcharts/demo/nested');
        mkdirSync(directory, { recursive: true });
        mkdirSync(join(root, 'code/modules'), { recursive: true });
        writeFileSync(join(root, 'code/modules/example.d.ts'),
            'export const value: number;');
        writeFileSync(join(directory, 'tsconfig.json'), JSON.stringify({
            extends: '../../../tsconfig.json',
            files: ['../../../tsglobal.d.ts', 'demo.ts']
        }));
        writeFileSync(join(directory, 'demo.ts'), `
            import Highcharts from 'highcharts';
            import { value } from 'highcharts/modules/example';
            Highcharts.chart('container', { value });
        `);

        for (const batch of [false, true]) {
            typecheckSamples({
                batch,
                path: 'samples/highcharts/demo/nested/demo.ts'
            });
        }
        deepStrictEqual(findEmittedFiles(root), []);
    });
});

test('resolves overridden paths relative to the config that defines them', () => {
    withFixture(root => {
        const directory = join(root, 'samples/highcharts/demo/nested');
        mkdirSync(join(directory, 'types'), { recursive: true });
        writeFileSync(join(directory, 'types/api.d.ts'),
            'export const value: number;');
        writeFileSync(join(directory, 'tsconfig.json'), JSON.stringify({
            extends: '../../../tsconfig.json',
            compilerOptions: { paths: { 'sample-api': ['./types/api'] } },
            files: ['../../../tsglobal.d.ts', 'demo.ts']
        }));
        writeFileSync(join(directory, 'demo.ts'), `
            import { value } from 'sample-api';
            Highcharts.chart('container', { value });
        `);

        for (const batch of [false, true]) {
            typecheckSamples({
                batch,
                path: 'samples/highcharts/demo/nested/demo.ts'
            });
        }
    });
});

test('prints nested overload explanations and subsequent diagnostics', context => {
    const output = context.mock.method(console, 'log', () => {});

    withFixture(root => {
        writeFileSync(join(root, 'samples/highcharts/demo/demo.ts'), `
            declare function convert(value: number): void;
            declare function convert(value: string): void;
            convert(true);
            const invalid: number = 'not a number';
        `);

        for (const batch of [false, true]) {
            output.mock.resetCalls();
            throws(() => typecheckSamples({
                batch,
                path: 'samples/highcharts/demo/demo.ts'
            }), /2 errors in 1 out of 1 files/);

            const diagnostics = output.mock.calls.map(
                call => call.arguments.join(' ')
            ).join('\n');
            match(diagnostics, /TS2769/);
            match(diagnostics, /boolean.*string/);
            match(diagnostics, /TS2322/);
        }
    });
});

test('isolates globals between demos and emits no files', () => {
    withFixture(root => {
        for (const sample of ['first', 'second']) {
            const directory = join(root, 'samples/highcharts', sample);
            mkdirSync(directory, { recursive: true });
            writeFileSync(join(directory, 'demo.ts'), `
                declare namespace Highcharts {
                    interface ChartOptions {
                        custom?: string;
                    }
                }
                const duplicate = 1;
                Highcharts.chart('container', {
                    value: duplicate,
                    custom: 'works'
                });
            `);
        }

        typecheckSamples();
        deepStrictEqual(findEmittedFiles(root), []);
    });
});

test('batch mode groups samples by their local tsconfig, not by product alone', () => {
    withFixture(root => {
        for (const sample of ['first', 'second']) {
            const directory = join(root, 'samples/highcharts/demo', sample);
            mkdirSync(directory, { recursive: true });
            writeFileSync(join(directory, 'tsconfig.json'), JSON.stringify({
                extends: '../../../tsconfig.json',
                files: ['../../../tsglobal.d.ts', 'demo.ts']
            }, null, 2));
            writeFileSync(join(directory, 'demo.ts'), `
                declare namespace Highcharts {
                    interface ChartOptions {
                        custom?: string;
                    }
                }
                const duplicate = 1;
                Highcharts.chart('container', {
                    value: duplicate,
                    custom: 'works'
                });
            `);
        }

        typecheckSamples({ batch: true, path: 'samples/highcharts/demo/*/demo.ts' });
    });
});

test('supports compiling multiple demos together in batch mode', () => {
    withFixture(root => {
        for (const sample of ['first', 'second']) {
            const directory = join(root, 'samples/highcharts', sample);
            mkdirSync(directory, { recursive: true });
            writeFileSync(join(directory, 'demo.ts'), `
                declare namespace Highcharts {
                    interface ChartOptions {
                        custom?: string;
                    }
                }
                const duplicate = 1;
                Highcharts.chart('container', {
                    value: duplicate,
                    custom: 'works'
                });
            `);
        }

        throws(
            () => typecheckSamples({ batch: true, path: 'samples/highcharts/*/demo.ts' }),
            /errors in/
        );
    });
});

test('throws for a real demo type error', () => {
    withFixture(root => {
        writeFileSync(join(root, 'samples/maps/demo/demo.ts'), `
            declare namespace Highcharts {
                interface ChartOptions {
                    custom?: string;
                }
            }
            Highcharts.chart('container', {
                value: 'not a number',
                custom: 'works'
            });
        `);

        throws(() => typecheckSamples(), /errors in/);
    });
});

test('does not leak namespace augmentations between demos', () => {
    withFixture(root => {
        const directory = join(root, 'samples/highcharts/leak');
        mkdirSync(directory, { recursive: true });
        writeFileSync(join(directory, 'demo.ts'), `
            Highcharts.chart('container', { value: 1, custom: 'leaked' });
        `);

        throws(() => typecheckSamples(), /errors in/);
    });
});

test('--path skips an unrelated failing demo', () => {
    withFixture(root => {
        const failingDemo = join(root, 'samples/highcharts/unrelated/demo.ts');
        mkdirSync(join(root, 'samples/highcharts/unrelated'), { recursive: true });
        writeFileSync(failingDemo, `
            declare namespace Highcharts {
                interface ChartOptions {
                    custom?: string;
                }
            }
            Highcharts.chart('container', {
                value: 'not a number',
                custom: 'works'
            });
        `);

        typecheckSamples({ path: 'samples/highcharts/demo/demo.ts' });
    });
});

test('--path preserves brace globs', () => {
    withFixture(() => {
        typecheckSamples({
            path: 'samples/{highcharts,stock}/demo/demo.ts'
        });
    });
});

test('repeated --path selections include failures in every selected product', () => {
    withFixture(root => {
        writeFileSync(join(root, 'samples/stock/demo/demo.ts'),
            "Highcharts.chart('container', { value: 'not a number' });");

        throws(() => typecheckSamples({
            path: [
                'samples/maps/demo/demo.ts',
                'samples/{highcharts,stock}/demo/demo.ts'
            ]
        }), /errors in/);
    });
});

test('fails when no demo.ts matches --path', () => {
    withFixture(() => {
        throws(() => typecheckSamples({ path: 'samples/missing/**/demo.ts' }),
            /No demo\.ts samples matched/);
    });
});

test('fails when generated declarations are missing', () => {
    withFixture(() => {
        throws(() => typecheckSamples(), /Build declarations first/);
    }, { declarations: false });
});
