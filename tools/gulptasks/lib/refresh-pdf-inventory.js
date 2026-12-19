/*
 * Copyright (C) Highsoft AS
 */

const { hash, randomUUID } = require('node:crypto');
const { readFile, rename, rm, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const log = require('../../libs/log');
const { collectCandidate: collectBundleCandidate } = require('./pdf-bundle-candidate');

const inventoryFile = 'tools/gulptasks/lib/pdf-bundle-components.json';

async function readSourceMap(path) {
    try {
        return JSON.parse(await readFile(path + '.map', 'utf8'));
    } catch (error) {
        if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) {
            throw error;
        }
        return null;
    }
}

function reviewPrevious(name, previous, proposal) {
    if (previous.license !== proposal.license) {
        proposal.manualReview.push(`Review the supplier license change for ${name}.`);
    }
    if (!isDeepStrictEqual(previous.peerDependencies || {}, proposal.peerDependencies || {})) {
        proposal.manualReview.push(`Review the changed peer dependency relationships for ${name}.`);
    }

    function reviewComponents(components, parent) {
        for (const component of components) {
            const path = `${parent} > ${component.name}`;
            const candidates = proposal.packages.filter(item => item.name === component.name);
            if (component.purl && !candidates.length) {
                proposal.manualReview.push(
                    `Confirm whether ${path} was removed or remains bundled or generated, and review its licenses and relationships.`
                );
            } else if (!component.purl || component.note || parent !== name || component.components?.length) {
                proposal.manualReview.push(
                    `Recheck the audited evidence, licenses and relationships for ${path}.`
                );
            }
            if (candidates.some(item => item.license !== component.license)) {
                proposal.manualReview.push(`Review the candidate license evidence for ${path}.`);
            }
            reviewComponents(component.components || [], path);
        }
    }

    reviewComponents(previous.components || [], name);
}

async function refreshPdfInventory(vendorFiles, root = process.cwd(), collectCandidate = collectBundleCandidate) {
    const output = join(root, inventoryFile);
    const originalContents = await readFile(output);
    const original = JSON.parse(originalContents.toString('utf8'));
    const inventory = { ...original };

    for (const [name, entry] of Object.entries(original)) {
        const previous = { ...entry };
        delete previous.pendingReview;
        const files = vendorFiles.filter(([supplier]) => supplier === name);
        if (files.length !== 2 || files[0][2] === files[1][2]) {
            throw new Error(`Expected two distinct vendor variants for ${name}.`);
        }
        const supplier = join(root, 'node_modules', name);
        const manifest = JSON.parse(await readFile(join(supplier, 'package.json'), 'utf8'));
        const { version, license, peerDependencies } = manifest;
        if (typeof version !== 'string' || !version) {
            throw new Error(`Missing version in the installed ${name} package manifest.`);
        }
        const variants = await Promise.all(files.map(async ([, source, filename]) => {
            const [bytes, installed] = await Promise.all([
                readFile(join(root, 'vendor', filename)),
                readFile(join(supplier, source))
            ]);
            if (!bytes.equals(installed)) {
                throw new Error(`vendor/${filename} differs from the installed ${name} bundle at ${source}.`);
            }
            return { filename, source, bytes };
        }));
        const digests = Object.fromEntries(variants.map(({ filename, bytes }) => [
            filename, hash('sha256', bytes)
        ]));
        if (version === previous.version && isDeepStrictEqual(digests, previous.files)) {
            inventory[name] = previous;
            continue;
        }

        await Promise.all(variants.map(async variant => {
            variant.map = await readSourceMap(join(supplier, variant.source));
        }));
        const { source, packages, manualReview } = await collectCandidate(name, manifest, variants, previous);
        const { pendingReview } = entry;
        if (!source && pendingReview?.source &&
            version === pendingReview.version && isDeepStrictEqual(digests, pendingReview.files)) {
            log.warn(`Supplier release evidence is unavailable for ${name}@${version}. Kept the existing PDF inventory proposal for the matching vendor files.`);
            continue;
        }
        const proposal = {
            version,
            ...(license && { license }),
            files: digests,
            ...(peerDependencies && { peerDependencies }),
            ...(source && { source }),
            packages,
            manualReview: [
                ...manualReview,
                'Check both variants for newly copied or generated code and data, and review their licenses.'
            ]
        };
        for (const candidate of packages) {
            if (candidate.variants?.length === 1) {
                proposal.manualReview.push(
                    `Check whether ${candidate.name}@${candidate.version} is bundled only in ${candidate.variants[0]}. The source map evidence is limited to that variant.`
                );
            }
        }
        reviewPrevious(name, previous, proposal);
        proposal.manualReview = [...new Set(proposal.manualReview)];
        inventory[name] = { ...previous, pendingReview: proposal };
    }

    const changed = !isDeepStrictEqual(original, inventory);
    if (changed) {
        const temporary = output + '.' + randomUUID();
        try {
            await writeFile(temporary, JSON.stringify(inventory, null, 2) + '\n');
            if (!originalContents.equals(await readFile(output))) {
                throw new Error('The PDF inventory changed during evidence collection. Rerun the refresh.');
            }
            await rename(temporary, output);
        } finally {
            await rm(temporary, { force: true });
        }
    }

    const pending = Object.entries(inventory)
        .filter(([, entry]) => entry.pendingReview)
        .map(([name, { pendingReview }]) => `${name}@${pendingReview.version}`);
    if (pending.length) {
        const status = changed ? 'Updated the PDF inventory. ' : '';
        log.warn(`${status}Manual review is pending for ${pending.join(', ')}. See pendingReview.manualReview in ${inventoryFile}.`);
    } else {
        log.success(
            changed ?
                'Cleared stale PDF inventory proposals. The audited inventory is current.' :
                'The audited PDF inventory is current.'
        );
    }
}

module.exports = { refreshPdfInventory };
