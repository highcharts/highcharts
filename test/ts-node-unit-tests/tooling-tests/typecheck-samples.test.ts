import { deepStrictEqual, match, ok, throws } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import {
    copyFileSync, mkdirSync, mkdtempSync, readFileSync,
    readdirSync, rmSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { getCompiler } from '../../../tools/libs/typescript.js';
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

test('uses the installed native compiler for all four products', () => {
    withFixture(() => {
        const checked: string[] = [];
        const { launcher } = getCompiler();
        const tsgo = resolveTsgoBinary({});
        deepStrictEqual(tsgo.args, [launcher]);
        typecheckSamples({}, {
            tsgo,
            onDemo(file: string, result: { launcher: string, status: number }) {
                deepStrictEqual(result.launcher, launcher);
                deepStrictEqual(result.status, 0);
                checked.push(relative('.', file));
            }
        });
        deepStrictEqual(checked.sort(), products.map(product =>
            join('samples', product, 'demo', 'demo.ts')
        ).sort());
    });
});

test('a compiler error never retries with the legacy API', context => {
    withFixture(root => {
        const launcher = join(root, 'candidate compiler.cjs');
        writeFileSync(launcher, `
            console.log('demo.ts(1,1): error TS2322: candidate only');
            process.exitCode = 2;
        `);
        const tsgo = resolveTsgoBinary({ HIGHCHARTS_TYPECHECK_TSGO: launcher });
        const output = context.mock.method(console, 'log', () => {});
        for (const batch of [false, true]) {
            output.mock.resetCalls();
            const argv = { batch, path: 'samples/maps/demo/demo.ts' };
            throws(() => typecheckSamples(argv, { tsgo }), /1 errors in 1/);
            match(output.mock.calls.map(
                call => call.arguments.join(' ')
            ).join('\n'), /TS2322.*candidate only/);
        }
        typecheckSamples({ legacy: true, path: 'samples/maps/demo/demo.ts' });
        deepStrictEqual(findEmittedFiles(root), []);
    });
});

test('fails when the native launcher or platform package is missing', context => {
    withFixture(root => {
        const native = join(root, 'native');
        const source = dirname(require.resolve('@typescript/native/package.json'));
        const launcher = join(native, 'bin/tsc');
        const tsgo = { ...resolveTsgoBinary({}), args: [launcher] };
        const argv = { path: 'samples/maps/demo/demo.ts' };
        const output = context.mock.method(console, 'log', () => {});
        throws(() => typecheckSamples(argv, { tsgo }), /errors in/);
        // Copy the real launcher without its platform-specific optional dependency.
        mkdirSync(join(native, 'bin'), { recursive: true });
        mkdirSync(join(native, 'lib'));
        for (const file of ['package.json', 'bin/tsc', 'lib/tsc.js', 'lib/getExePath.js']) {
            copyFileSync(join(source, file), join(native, file));
        }
        output.mock.resetCalls();
        throws(() => typecheckSamples(argv, { tsgo }), /errors in/);
        match(output.mock.calls.map(
            call => call.arguments.join(' ')
        ).join('\n'), /Unable to resolve @typescript\/typescript-/);
    });
});

test('a terminal hangup while the comparison worker starts cleans up', {
    skip: process.platform === 'win32'
}, async context => {
    const root = mkdtempSync(join(tmpdir(), 'comparison-start-'));
    context.after(() => rmSync(root, { recursive: true, force: true }));
    const preload = join(root, 'cancel.cjs');
    writeFileSync(preload, `
        const cp = require('node:child_process');
        const fork = cp.fork;
        cp.fork = (...args) => {
            const worker = fork(...args);
            process.kill(process.pid, 'SIGHUP');
            return worker;
        };
    `);
    const comparison = spawn(process.execPath, [
        '--require', preload,
        require.resolve('../../../tools/compare-typescript.js'), '--smoke'
    ], { env: { ...process.env, TMPDIR: root }, timeout: 15000 });
    deepStrictEqual(await once(comparison, 'close'), [129, null]);
    deepStrictEqual(readdirSync(root), ['cancel.cjs']);
});

test('cancelling the comparison stops the compiler and cleans up', {
    // Windows has no POSIX signals for terminating a child process group.
    skip: process.platform === 'win32'
}, async context => {
    const root = mkdtempSync(join(tmpdir(), 'comparison-cancel-'));
    context.after(() => rmSync(root, { recursive: true, force: true }));
    const preload = join(root, 'slow.cjs');
    const ready = join(root, 'ready');
    writeFileSync(preload, `
        if (process.argv[1] === ${JSON.stringify(getCompiler(true).launcher)}) {
            const fs = require('node:fs');
            fs.writeFileSync(${JSON.stringify(ready)}, String(process.pid));
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10000);
            fs.writeFileSync(${JSON.stringify(join(root, 'finished'))}, 'unexpected');
        }
    `);
    const comparison = spawn(process.execPath, [
        require.resolve('../../../tools/compare-typescript.js'), '--smoke'
    ], {
        env: { ...process.env, NODE_OPTIONS: `--require="${preload}"`, TMPDIR: root },
        timeout: 15000,
        killSignal: 'SIGKILL'
    });
    const closed = once(comparison, 'close');
    const pid = await context.waitFor(() => {
        const value = Number(readFileSync(ready, 'utf8'));
        ok(value > 0);
        return value;
    }, { timeout: 10000 });
    comparison.kill('SIGTERM');
    deepStrictEqual(await closed, [143, null]);
    await context.waitFor(() => throws(() => process.kill(pid, 0), { code: 'ESRCH' }));
    deepStrictEqual(readdirSync(root).sort(), ['ready', 'slow.cjs']);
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
