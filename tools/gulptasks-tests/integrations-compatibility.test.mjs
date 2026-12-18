import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
    buildPackage,
    changelogLinks,
    githubRepo,
    migrationGuideLink,
    toMarkdown
} from '../integrations-compatibility.mjs';

/**
 * Peer dependencies as published by @highcharts/react.
 *
 * @param {string} highcharts Highcharts range.
 * @return {object} peerDependencies.
 */
function peers(highcharts) {
    return {
        '@types/react': '>=18',
        highcharts,
        react: '>=18',
        'react-dom': '>=18'
    };
}

const packument = {
    name: '@highcharts/react',
    'dist-tags': { latest: '5.1.0' },
    time: {
        '4.0.0': '2025-02-17T10:24:56.910Z',
        '5.0.0': '2026-05-07T09:23:28.301Z',
        '5.1.0': '2026-06-10T11:06:12.360Z',
        '6.0.0-beta.1': '2026-12-01T00:00:00.000Z'
    },
    versions: {
        '4.0.0': { version: '4.0.0' },
        '5.0.0': { version: '5.0.0', peerDependencies: peers('>=12.0.0') },
        '5.1.0': {
            version: '5.1.0',
            peerDependencies: {
                ...peers('^13.0.0 || ^14.0.0'),
                next: '>=15',
                vite: '>=6'
            },
            peerDependenciesMeta: {
                '@types/react': { optional: true },
                next: { optional: true },
                vite: { optional: true }
            }
        },
        '6.0.0-beta.1': { version: '6.0.0-beta.1' }
    }
};

test('lists every stable version, newest first', () => {
    const pkg = buildPackage(packument);

    assert.deepEqual(
        pkg.versions.map(v => v.version),
        ['5.1.0', '5.0.0', '4.0.0']
    );
    assert.equal(pkg.versions[0].released, '2026-06-10');
    assert.deepEqual(pkg.versions.map(v => v.latest), [true, false, false]);
    assert.equal(
        pkg.versions[0].links.npm,
        'https://www.npmjs.com/package/@highcharts/react/v/5.1.0'
    );
});

test('lists every peer column, Highcharts first', () => {
    assert.deepEqual(
        buildPackage(packument).columns.peerDependencies,
        ['highcharts', '@types/react', 'react', 'react-dom', 'next', 'vite']
    );
});

test('links changelog headings and migration guides per version', () => {
    const changelog = changelogLinks(
        '# Changelog\n\n## v5.1.0\n\nText\n\n## [4.0.0](https://github.com/highcharts/highcharts-react/compare/v3.2.4...v4.0.0) (2025-02-17)\n',
        'highcharts/highcharts-react'
    );
    const pkg = buildPackage(packument, {
        changelog,
        migrationGuide: version => (version === '5.0.0' ? 'guide-v5' : null)
    });

    assert.deepEqual(pkg.versions.map(v => v.links.changelog), [
        'https://github.com/highcharts/highcharts-react/blob/HEAD/' +
        'CHANGELOG.md#v510',
        null,
        'https://github.com/highcharts/highcharts-react/blob/HEAD/' +
        'CHANGELOG.md#400-2025-02-17'
    ]);
    assert.deepEqual(
        pkg.versions.map(v => v.links.migrationGuide),
        [null, 'guide-v5', null]
    );
});

test('finds migration guides in the docs folder', async () => {
    const docs = await fs.mkdtemp(join(tmpdir(), 'hc-compat-'));

    try {
        await fs.mkdir(join(docs, 'react'));
        await fs.writeFile(join(docs, 'react', 'v5-migration-guide.md'), '');

        assert.equal(
            migrationGuideLink('@highcharts/react', '5.0.0', docs),
            'https://www.highcharts.com/docs/react/v5-migration-guide'
        );
        assert.equal(
            migrationGuideLink('@highcharts/react', '5.1.0', docs),
            null
        );
        assert.equal(
            migrationGuideLink('@highcharts/react', '4.0.0', docs),
            null
        );
        assert.equal(migrationGuideLink('highcharts-vue', '5.0.0', docs), null);
    } finally {
        await fs.rm(docs, { recursive: true, force: true });
    }
});

test('reads GitHub repositories from package.json', () => {
    for (const repository of [
        { url: 'git+https://github.com/highcharts/highcharts-react.git' },
        'https://github.com/highcharts/highcharts-react',
        'git@github.com:highcharts/highcharts-react.git'
    ]) {
        assert.equal(githubRepo(repository), 'highcharts/highcharts-react');
    }
    assert.equal(githubRepo({ url: 'https://gitlab.com/a/b' }), void 0);
});

test('renders one row per version with explicit missing values', () => {
    const md = toMarkdown([buildPackage(packument)]);

    assert.match(
        md,
        /\| Version \| Released \| Latest \| Highcharts \| @types\/react \| React \| react-dom \| Next\.js \| Vite \| npm \| Changelog \| Migration guide \|/u
    );
    assert.match(md, /\| 5\.1\.0 \| 2026-06-10 \| yes \| \^13\.0\.0 \\\|\\\| \^14\.0\.0 \| >=18 \(optional\) \| >=18 \| >=18 \| >=15 \(optional\) \| >=6 \(optional\) \| \[npm 5\.1\.0\]\(https:\/\/www\.npmjs\.com\/package\/@highcharts\/react\/v\/5\.1\.0\) \| none \| none \|/u);
    assert.match(
        md,
        /\| 4\.0\.0 \| 2025-02-17 \| no \| not declared \| not declared \| not declared \| not declared \| not declared \| not declared \|/u
    );
});
