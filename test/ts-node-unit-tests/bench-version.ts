import { execFileSync } from 'node:child_process';

import { warn } from '../../tools/libs/log.js';

function git(...args: string[]): string {
    return execFileSync('git', args, {
        cwd: __dirname,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe']
    }).trim();
}

/**
 * Reads the parents from the commit itself. git log does not show them in CI,
 * which fetches a single commit.
 */
function getParents(): string[] {
    const header = git('cat-file', 'commit', 'HEAD').split('\n\n')[0];

    return Array.from(header.matchAll(/^parent (.+)$/gm), match => match[1]);
}

/**
 * Describes the checked-out commit and how it is measured, in the format of
 * `versions` in the perf-monitor payload, but without the role and the times.
 *
 * Returns undefined when git fails, because benchmarks also run without it.
 */
export function describeVersion(
    definition: { harness: string, definitionVersion: number }
) {
    try {
        const sha = git('rev-parse', 'HEAD');

        // CI checks out a pull request without a branch. GITHUB_REF then has
        // its name, but it belongs to GITHUB_SHA and to no other commit.
        const { GITHUB_REF, GITHUB_SHA } = process.env;
        const ref = git('branch', '--show-current') ||
            (sha === GITHUB_SHA && GITHUB_REF) ||
            'HEAD';

        return {
            ref,
            sha,
            committedAt: git('show', '-s', '--no-show-signature', '--format=%cI', 'HEAD'),
            // The merge commit of a pull request is temporary, its parents stay
            parents: /^refs\/pull\/\d+\/merge$/.test(ref) ?
                getParents() :
                undefined,
            context: {
                ...definition,
                harnessRevision: sha,
                tools: { node: process.versions.node }
            }
        };
    } catch (error) {
        warn(`The measured version is not recorded: ${error.message}`);
    }
}
