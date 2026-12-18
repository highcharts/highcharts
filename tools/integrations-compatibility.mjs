/**
 * Generates the Highcharts integrations compatibility table from the npm
 * registry. Every stable version of each package in `PACKAGES` gets one row
 * with its release date, its declared peer dependencies (marked when optional
 * in `peerDependenciesMeta`), and links to npm, its changelog entry and, for
 * major releases, the migration guide.
 *
 * Usage: From root, run
 *
 * node tools/integrations-compatibility.mjs [--out <dir>]
 */

/* eslint-disable no-console */

import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
// eslint-disable-next-line node/no-unpublished-import
import semver from 'semver';

// To add an integration, add its npm package name.
export const PACKAGES = [
    '@highcharts/react',
    'highcharts-vue',
    'highcharts-angular'
];

const LABELS = {
    highcharts: 'Highcharts',
    next: 'Next.js',
    react: 'React',
    typescript: 'TypeScript',
    vite: 'Vite'
};

const DOCS_DIR = fileURLToPath(new URL('../docs/', import.meta.url));

const HELP = `Usage: node tools/integrations-compatibility.mjs [--out <dir>]

Reads every stable version of ${PACKAGES.join(', ')} from the npm registry
and writes compatibility.json and compatibility.md to <dir>.

Options:
  --out <dir>  Output directory (default: tmp/integrations-compatibility)
  -h, --help   Show this help`;

/**
 * Returns the display name of a dependency column.
 *
 * @param {string} name Package name.
 * @return {string} Column label.
 */
function label(name) {
    return LABELS[name] ?? name;
}

/**
 * Removes duplicates and keeps the first occurrence order.
 *
 * @param {Array<string>} items Items.
 * @return {Array<string>} Unique items.
 */
function unique(items) {
    return [...new Set(items)];
}

/**
 * Returns `owner/repo` for a package.json `repository` on GitHub.
 *
 * @param {string|{url?: string}|undefined} repository Repository field.
 * @return {string|undefined} The GitHub repository, if any.
 */
export function githubRepo(repository) {
    const url = typeof repository === 'string' ?
        repository :
        repository?.url;

    return url?.match(
        /github\.com[/:]([^/]+\/[^/#]+?)(?:\.git)?(?:[/#]|$)/u
    )?.[1];
}

/**
 * Returns the anchor GitHub generates for a markdown heading.
 *
 * @param {string} heading Heading text.
 * @return {string} Anchor without `#`.
 */
export function githubSlug(heading) {
    return heading
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s_-]/gu, '')
        .replace(/\s/gu, '-');
}

/**
 * Maps each version with a changelog heading (e.g. `## v5.5.0`) to the URL of
 * that heading.
 *
 * @param {string} markdown CHANGELOG.md content.
 * @param {string} repo GitHub repository as `owner/repo`.
 * @return {Map<string, string>} Changelog URL per version.
 */
export function changelogLinks(markdown, repo) {
    const links = new Map();

    for (const [, heading] of markdown.matchAll(/^#{1,6}\s+(.+?)\s*$/gmu)) {
        // GitHub renders `[2.0.3](url)` as its text, `2.0.3`
        const text = heading.replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1');
        const version = semver.valid(text.split(/\s/u)[0]);

        if (version && !links.has(version)) {
            links.set(
                version,
                `https://github.com/${repo}/blob/HEAD/CHANGELOG.md#` +
                githubSlug(text)
            );
        }
    }

    return links;
}

/**
 * Returns the URL of `docs/<integration>/v<major>-migration-guide.md` for a
 * major release (`x.0.0`), or null for other versions and when this repository
 * has no such guide.
 *
 * @param {string} name Package name, e.g. `@highcharts/react`.
 * @param {string} version Version, e.g. `5.0.0`.
 * @param {string} [docsDir] Docs folder to look in.
 * @return {string|null} Migration guide URL.
 */
export function migrationGuideLink(name, version, docsDir = DOCS_DIR) {
    if (semver.minor(version) || semver.patch(version)) {
        return null;
    }

    const integration = name
        .replace(/^@highcharts\//u, '')
        .replace(/^highcharts-/u, '');
    const page = `${integration}/v${semver.major(version)}-migration-guide`;

    return existsSync(join(docsDir, `${page}.md`)) ?
        `https://www.highcharts.com/docs/${page}` :
        null;
}

/**
 * Peer dependency columns, Highcharts first.
 *
 * @param {Array<object>} manifests Version manifests.
 * @return {Array<string>} Column package names.
 */
function peerColumns(manifests) {
    return unique(
        manifests.flatMap(m => Object.keys(m.peerDependencies ?? {}))
    )
        .sort((a, b) => (b === 'highcharts') - (a === 'highcharts'));
}

/**
 * Builds the compatibility data of one package from its full npm packument.
 *
 * @param {object} packument Full npm registry document of the package.
 * @param {object} [options] Link sources.
 * @param {Map<string, string>} [options.changelog] Changelog URL per version.
 * @param {Function} [options.migrationGuide] Returns the guide URL of a
 * version.
 * @return {object} Package compatibility data.
 */
export function buildPackage(packument, options = {}) {
    const {
        changelog = new Map(),
        migrationGuide = () => null
    } = options;
    const latest = packument['dist-tags']?.latest ?? null;
    const manifests = Object.values(packument.versions ?? {})
        .filter(m => semver.valid(m.version) && !semver.prerelease(m.version))
        .sort((a, b) => semver.rcompare(a.version, b.version));

    return {
        name: packument.name,
        latest,
        columns: {
            peerDependencies: peerColumns(manifests)
        },
        versions: manifests.map(m => ({
            version: m.version,
            released: packument.time?.[m.version]?.slice(0, 10) ?? null,
            latest: m.version === latest,
            peerDependencies: m.peerDependencies ?? {},
            peerDependenciesMeta: m.peerDependenciesMeta ?? {},
            links: {
                npm: `https://www.npmjs.com/package/${packument.name}/v/` +
                    m.version,
                changelog: changelog.get(m.version) ?? null,
                migrationGuide: migrationGuide(m.version)
            }
        }))
    };
}

/**
 * Joins names as `A, B and C`.
 *
 * @param {Array<string>} items Names.
 * @return {string} Joined names.
 */
function list(items) {
    return items.length > 1 ?
        `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` :
        items[0];
}

/**
 * Renders a markdown table row, escaping pipes such as in `^18 || ^19`.
 *
 * @param {Array<string>} cells Cell values.
 * @return {string} Table row.
 */
function row(cells) {
    return `| ${
        cells.map(value => String(value).replace(/\|/gu, '\\|')).join(' | ')
    } |`;
}

/**
 * Renders a markdown link, or `none` without a URL.
 *
 * @param {string} text Link text.
 * @param {string|null} url Link target.
 * @return {string} Markdown link.
 */
function link(text, url) {
    return url ? `[${text}](${url})` : 'none';
}

/**
 * Renders one table per package, one row per version.
 *
 * @param {Array<object>} packages Data from `buildPackage`.
 * @return {string} Markdown document.
 */
export function toMarkdown(packages) {
    const sections = packages.map(pkg => {
        const peers = pkg.columns.peerDependencies;
        const intro = peers.length ?
            `${list(peers.map(label))}: peer dependency ranges declared in ` +
            'each release\'s package.json ("not declared" when missing, ' +
            '"optional" when only needed if you use that package).' :
            '';

        const head = [
            'Version',
            'Released',
            'Latest',
            ...peers.map(label),
            'npm',
            'Changelog',
            'Migration guide'
        ];
        const rows = pkg.versions.map(v => [
            v.version,
            v.released ?? 'unknown',
            v.latest ? 'yes' : 'no',
            ...peers.map(key => {
                const range = v.peerDependencies[key] ?? 'not declared';

                return v.peerDependenciesMeta[key]?.optional ?
                    `${range} (optional)` :
                    range;
            }),
            link(`npm ${v.version}`, v.links.npm),
            link(`Changelog ${v.version}`, v.links.changelog),
            link(
                `v${semver.major(v.version)} migration guide`,
                v.links.migrationGuide
            )
        ]);

        return [
            `## ${pkg.name}`,
            intro,
            [row(head), row(head.map(() => '---')), ...rows.map(row)]
                .join('\n')
        ].filter(Boolean).join('\n\n');
    });

    return [
        '# Highcharts integrations compatibility',
        'Generated by `tools/integrations-compatibility.mjs` from the npm ' +
        'registry. Do not edit by hand.',
        ...sections
    ].join('\n\n') + '\n';
}

/**
 * Fetches a URL. Returns null on 404 and throws on other errors.
 *
 * @param {string} url URL to fetch.
 * @return {Promise<Response|null>} The response.
 */
async function fetchOk(url) {
    const response = await fetch(url);

    if (!response.ok && response.status !== 404) {
        throw new Error(`${url} responded with HTTP ${response.status}`);
    }

    return response.ok ? response : null;
}

/**
 * Fetches every package and writes compatibility.json and compatibility.md.
 *
 * @return {Promise<void>} Resolves when the files are written.
 */
async function main() {
    const { values } = parseArgs({
        options: {
            out: { type: 'string', default: 'tmp/integrations-compatibility' },
            help: { type: 'boolean', short: 'h' }
        }
    });

    if (values.help) {
        console.log(HELP);
        return;
    }

    const packages = [];

    for (const name of PACKAGES) {
        const response = await fetchOk(
            `https://registry.npmjs.org/${name.replace('/', '%2F')}`
        );

        if (!response) {
            throw new Error(`${name} is not published on npm`);
        }

        const packument = await response.json();
        const repo = githubRepo(packument.repository);
        const changelog = repo && await fetchOk(
            `https://raw.githubusercontent.com/${repo}/HEAD/CHANGELOG.md`
        );

        packages.push(buildPackage(packument, {
            changelog: changelog ?
                changelogLinks(await changelog.text(), repo) :
                new Map(),
            migrationGuide: version => migrationGuideLink(name, version)
        }));
    }

    await mkdir(values.out, { recursive: true });
    await writeFile(
        join(values.out, 'compatibility.json'),
        JSON.stringify({ packages }, null, 4) + '\n'
    );
    await writeFile(
        join(values.out, 'compatibility.md'),
        toMarkdown(packages)
    );

    console.log(`Wrote compatibility.json and compatibility.md to ${
        values.out
    }`);
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href
) {
    main().catch(error => {
        console.error(error.message);
        process.exitCode = 1;
    });
}
