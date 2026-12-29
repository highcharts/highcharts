import { defineConfig, devices } from '@playwright/test';

const visualBatches = Number(process.env.VISUAL_TEST_BATCHES || 1);
if (!Number.isInteger(visualBatches) || visualBatches < 1 || visualBatches > 2) {
    throw new Error('VISUAL_TEST_BATCHES must be 1 or 2.');
}

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
    testDir: './tests',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: 0,
    workers: process.env.CI ? 2 : undefined,
    reporter: [
        [process.env.CI ? 'dot' : 'line'],
        ['html', { open: 'never' }],
        ['./tests/qunit/utils/browser-log-note-reporter.ts'],
        ['./tests/visual/visual-reporter.ts']
    ],
    use: {
        trace: 'on-first-retry',
        baseURL: 'http://localhost',
    },

    projects: [
        {
            name: 'setup-highcharts',
            testMatch: 'setup-highcharts.mts',
        },
        {
            name: 'setup-visual',
            testMatch: 'setup-visual.mts',
        },
        {
            name: 'highcharts',
            testDir: './tests/highcharts',
            testIgnore: 'gpu-series/**',
            use: { ...devices['Desktop Chrome'] },
            dependencies: ['setup-highcharts'],
        },
        {
            name: 'highcharts-firefox',
            testDir: './tests/highcharts',
            testIgnore: 'gpu-series/**',
            use: { ...devices['Desktop Firefox'] },
            dependencies: ['setup-highcharts'],
        },
        {
            name: 'highcharts-webkit',
            testDir: './tests/highcharts',
            testIgnore: 'gpu-series/**',
            use: { ...devices['Desktop Safari'] },
            dependencies: ['setup-highcharts'],
        },
        {
            name: 'qunit',
            testDir: './tests/qunit',
            use: {
                ...devices['Desktop Chrome'],
                headless: true,
                launchOptions: {
                    args: [
                        '--enable-gpu',
                        '--ignore-gpu-blocklist',
                        '--enable-zero-copy',
                        '--use-angle=gl',
                        '--use-gl=angle',
                        '--disable-software-rasterizer'
                    ]
                },
                trace: 'off'
            },
            dependencies: ['setup-highcharts'],
        },
        {
            name: 'visual',
            testDir: './tests/visual',
            fullyParallel: false,
            workers: visualBatches,
            use: {
                ...devices['Desktop Chrome'],
                headless: true,
                launchOptions: {
                    args: [
                        '--enable-gpu',
                        '--ignore-gpu-blocklist',
                        '--enable-zero-copy',
                        '--use-angle=gl',
                        '--use-gl=angle',
                        '--disable-software-rasterizer'
                    ]
                }
            },
            dependencies: ['setup-visual'],
        },
        {
            name: 'qunit-firefox',
            testDir: './tests/qunit',
            use: {
                ...devices['Desktop Firefox'],
                headless: true,
                trace: 'off'
            },
            dependencies: ['setup-highcharts'],
        },
        {
            name: 'setup-dashboards',
            testMatch: 'setup-dashboards.mts',
        },
        {
            name: 'dashboards',
            testDir: './tests/dashboards',
            testIgnore: '**/visual/**',
            use: { ...devices['Desktop Chrome'] },
            dependencies: ['setup-dashboards'],
        },
        {
            name: 'dashboards-firefox',
            testDir: './tests/dashboards',
            testIgnore: '**/visual/**',
            use: { ...devices['Desktop Firefox'] },
            dependencies: ['setup-dashboards'],
        },
        {
            name: 'dashboards-webkit',
            testDir: './tests/dashboards',
            testIgnore: '**/visual/**',
            use: { ...devices['Desktop Safari'] },
            dependencies: ['setup-dashboards'],
        },
        {
            name: 'dashboards-visual',
            testDir: './tests/dashboards/visual',
            snapshotPathTemplate: '{testDir}/{testFilePath}-snapshots/{arg}{ext}',
            expect: {
                toHaveScreenshot: { maxDiffPixelRatio: 0.01, threshold: 0.1 }
            },
            use: { ...devices['Desktop Chrome'] },
            dependencies: ['setup-highcharts', 'setup-dashboards'],
        },
        {
            // Parallel audits skew each other's timings
            name: 'lighthouse',
            testDir: './tests/lighthouse',
            workers: 1,
            dependencies: ['setup-highcharts', 'setup-dashboards'],
        },
        {
            name: 'setup-grid-lite',
            testMatch: 'setup-grid-lite.mts',
        },
        {
            name: 'grid-lite',
            testDir: './tests/grid/grid-lite',
            testMatch: '**/*.spec.ts',
            use: { ...devices['Desktop Chrome'] },
            dependencies: ['setup-grid-lite'],
        },
        {
            name: 'grid-lite-firefox',
            testDir: './tests/grid/grid-lite',
            testMatch: '**/*.spec.ts',
            use: { ...devices['Desktop Firefox'] },
            dependencies: ['setup-grid-lite'],
        },
        {
            name: 'grid-lite-webkit',
            testDir: './tests/grid/grid-lite',
            testMatch: '**/*.spec.ts',
            use: { ...devices['Desktop Safari'] },
            dependencies: ['setup-grid-lite'],
        },
        {
            name: 'setup-grid-pro',
            testMatch: 'setup-grid-pro.mts',
        },
        {
            name: 'grid-pro',
            testDir: './tests/grid/grid-pro',
            testMatch: '**/*.spec.ts',
            use: { ...devices['Desktop Chrome'] },
            dependencies: ['setup-grid-pro'],
        },
        {
            name: 'grid-pro-firefox',
            testDir: './tests/grid/grid-pro',
            testMatch: '**/*.spec.ts',
            use: { ...devices['Desktop Firefox'] },
            dependencies: ['setup-grid-pro'],
        },
        {
            name: 'grid-pro-webkit',
            testDir: './tests/grid/grid-pro',
            testMatch: '**/*.spec.ts',
            use: { ...devices['Desktop Safari'] },
            dependencies: ['setup-grid-pro'],
        },
        {
            name: 'grid-shared',
            testDir: './tests/grid/shared',
            testMatch: '**/*.spec.ts',
            use: { ...devices['Desktop Chrome'] },
            dependencies: ['setup-grid-lite', 'setup-grid-pro'],
        },
        {
            // WebGPU needs a launch flag and a secure origin, the
            // latter arranged in tests/highcharts/gpu-series/utils.ts.
            // SwiftShader is what puts the rendered canvas into a
            // headless screenshot; without it the tests that read pixels
            // capture an empty frame.
            name: 'gpu-series',
            testDir: './tests/highcharts/gpu-series',
            use: {
                ...devices['Desktop Chrome'],
                launchOptions: {
                    args: [
                        '--enable-unsafe-webgpu',
                        '--use-angle=swiftshader'
                    ]
                }
            },
            dependencies: ['setup-highcharts'],
        },
        {
            // tests for mocking and utils and other playwright behaviour
            name: 'internal',
            testDir: './tests/internal',
            use: { ...devices['Desktop Chrome'] },
            dependencies: [
                'setup-dashboards',
                'setup-highcharts'
            ],
        },
    ],
});
