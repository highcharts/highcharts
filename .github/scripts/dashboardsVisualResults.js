// @ts-check

/**
 * Reads the Playwright JSON report of the Dashboards visual tests and writes
 * the names of the differing screenshots to a JSON file. Differing
 * screenshots do not fail the check, any other test error does.
 *
 * Usage: node .github/scripts/dashboardsVisualResults.js <report> <output>
 */

const { appendFileSync, readFileSync, writeFileSync } = require('node:fs');

const [reportPath, outputPath] = process.argv.slice(2);

if (!reportPath || !outputPath) {
    console.error('Usage: dashboardsVisualResults.js <report> <output>');
    process.exit(1);
}

/**
 * @param {string} text
 * @return {string}
 */
function stripAnsi(text) {
    // eslint-disable-next-line no-control-regex
    return text.replace(/\u001b\[[0-9;]*m/gu, '');
}

/**
 * @param {string} message
 * @return {boolean}
 */
function isScreenshotDiff(message) {
    return message.includes('toHaveScreenshot') && (
        message.includes('pixels (ratio') ||
        message.includes('Expected an image')
    );
}

const report = JSON.parse(readFileSync(reportPath, 'utf8'));
const errors = (report.errors || []).map(
    (/** @type {{ message: string }} */ error) => stripAnsi(error.message)
);
/** @type {string[]} */
const diffs = [];
let testCount = 0;

/**
 * @param {Array<any>} suites
 * @param {string[]} [titles]
 * Titles of the parent describe blocks.
 */
function checkSuites(suites = [], titles) {
    for (const suite of suites) {
        // The top level suites are the files
        const path = titles ? [...titles, suite.title] : [];

        for (const spec of suite.specs || []) {
            for (const test of spec.tests) {
                const result = test.results[test.results.length - 1];
                const messages = (result?.errors || []).map(
                    (/** @type {{ message: string }} */ error) =>
                        stripAnsi(error.message)
                );

                testCount++;

                if (test.status === 'expected') {
                    continue;
                }

                if (
                    test.status === 'unexpected' &&
                    messages.length &&
                    messages.every(isScreenshotDiff)
                ) {
                    for (const attachment of result.attachments) {
                        if (attachment.name.endsWith('-actual.png')) {
                            diffs.push(
                                attachment.name.replace('-actual.png', '.png')
                            );
                        }
                    }
                    continue;
                }

                errors.push(
                    [...path, spec.title].join(' › ') + ': ' +
                    (messages[0] || test.status).split('\n')[0]
                );
            }
        }
        checkSuites(suite.suites, path);
    }
}

checkSuites(report.suites);

if (!testCount) {
    errors.push('No tests ran.');
}

writeFileSync(outputPath, JSON.stringify(diffs, null, 2));

const summary = diffs.length ?
    'Visual differences found in:\n' +
        diffs.map(name => `* ${name}`).join('\n') :
    'No differences found';

console.log(summary);

if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        `## Dashboard visual diffs\n${summary}\n`
    );
}

for (const error of errors) {
    console.log(`::error::${error}`);
}

process.exitCode = errors.length ? 1 : 0;
