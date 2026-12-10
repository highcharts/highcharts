/*
 * Copyright (C) Highsoft AS
 */

const { hash, randomUUID } = require('node:crypto');
const { readFile, rename, rm, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { globSync } = require('glob');
const { task } = require('gulp');
const { satisfies } = require('semver');
const log = require('../libs/log');
const pdfBundles = require('./lib/pdf-bundle-components.json');
const { vendorFiles } = require('./unsorted/update-vendor');

// Directory names under build/dist and the corresponding main bundle banners.
const products = {
    highcharts: ['Highcharts JS'],
    highstock: ['Highcharts Stock', 'Highchart Stock', 'Highstock JS'],
    highmaps: ['Highcharts Maps', 'Highmaps JS'],
    gantt: ['Highcharts Gantt JS'],
    dashboards: ['Highcharts Dashboards'],
    'grid-lite': ['Highcharts Grid Lite', 'Highcharts Grid'],
    'grid-pro': ['Highcharts Grid Pro']
};

async function identifyVendors(digests) {
    const components = new Map();
    const dependencies = new Map();
    const peerRequirements = new Map();

    function addDependency(parent, child) {
        if (!dependencies.has(parent)) {
            dependencies.set(parent, new Set());
        }
        dependencies.get(parent).add(child);
    }

    function record(definition, location, parent) {
        const {
            name, version, license, licenses = license && [{ expression: license }], purl, source, note,
            externalReferences = [], type = 'library'
        } = definition;
        const ref = purl || source;
        if (!components.has(ref)) {
            components.set(ref, {
                type,
                'bom-ref': ref,
                name,
                ...(version && { version }),
                ...(purl && { purl }),
                ...(licenses && { licenses }),
                ...(note && { description: note }),
                evidence: { occurrences: [] }
            });
        }
        const component = components.get(ref);
        if (source || externalReferences.length) {
            component.externalReferences = source ?
                [{ type: 'evidence', url: source }, ...externalReferences] :
                externalReferences;
        }
        const { occurrences } = component.evidence;
        if (!occurrences.some(item => item.location === location)) {
            occurrences.push({ location });
        }
        addDependency(parent, ref);
        if (definition.peerDependencies) {
            peerRequirements.set(ref, definition.peerDependencies);
        }
        for (const child of definition.components || []) {
            record(child, location, ref);
        }
    }

    for (const [name, source, filename] of vendorFiles) {
        const location = 'code/lib/' + filename;
        const digest = digests.get(location);
        if (!digest) {
            continue;
        }

        const bundle = pdfBundles[name];
        if (bundle?.files[filename] === digest) {
            record({ ...bundle, name, purl: `pkg:npm/${name}@${bundle.version}` }, location, 'product');
            continue;
        }

        const pkg = join(__dirname, '../../node_modules', name);
        let manifest;
        try {
            if (digest !== hash('sha256', await readFile(join(pkg, source)))) {
                log.warn(`Cannot attribute ${location}: contents differ from installed ${name}.`);
                continue;
            }
            manifest = await readFile(join(pkg, 'package.json'), 'utf8');
        } catch (error) {
            if (error.code !== 'ENOENT') {
                throw error;
            }
            log.warn(`Cannot attribute ${location}: installed ${name} files are missing.`);
            continue;
        }

        const { version, license, peerDependencies } = JSON.parse(manifest);
        if (bundle) {
            log.warn(`No verified inventory of bundled dependencies for ${location} (${name}@${version}).`);
        }
        record({
            name, version, license, peerDependencies, purl: `pkg:npm/${name}@${version}`
        }, location, 'product');
    }
    // A shipped peer supplies a runtime dependency from its own file.
    for (const [caller, ranges] of peerRequirements) {
        for (const provider of dependencies.get('product')) {
            const { name, version } = components.get(provider);
            if (ranges[name] && satisfies(version, ranges[name])) {
                addDependency(caller, provider);
            }
        }
    }
    return {
        components: [...components.values()],
        dependencies: Array.from(dependencies, ([ref, children]) => ({ ref, dependsOn: [...children] }))
    };
}

async function distSbom(product = 'highcharts', distRoot = 'build/dist') {
    if (!Object.hasOwn(products, product)) {
        throw new Error('Choose a distribution from ' + Object.keys(products).join(', '));
    }
    const directory = join(distRoot, product);
    const entry = 'code/' + (product === 'gantt' ? 'highcharts-gantt' : product) + '.js';
    const files = globSync('**/*', {
        cwd: directory, nodir: true, posix: true, ignore: 'js-gzip/**'
    }).sort();
    if (!files.includes(entry)) {
        throw new Error(`Missing ${join(directory, entry)}. Build the product distribution first.`);
    }

    const digests = new Map();
    let version;
    for (const file of files) {
        const bytes = await readFile(join(directory, file));
        if (file === entry) {
            const banner = bytes.toString('utf8', 0, 1024);
            const match = /^ \* (?:@license )?([A-Za-z ]+) v(\d+\.\d+\.\d+[\w.+-]*)(?=\s|$)/mu.exec(banner);
            if (!products[product].includes(match?.[1])) {
                throw new Error(`Expected a ${products[product][0]} version banner in ${entry}.`);
            }
            version = match[2];
        }
        digests.set(file, hash('sha256', bytes));
    }

    const vendors = await identifyVendors(digests);
    const bom = {
        bomFormat: 'CycloneDX',
        specVersion: '1.6',
        version: 1,
        metadata: {
            component: {
                type: 'library',
                'bom-ref': 'product',
                name: products[product][0],
                version,
                supplier: { name: 'Highsoft AS' }
            }
        },
        components: [
            ...Array.from(digests, ([name, content]) => ({
                type: 'file', name, hashes: [{ alg: 'SHA-256', content }]
            })),
            ...vendors.components
        ],
        dependencies: vendors.dependencies,
        compositions: [{ aggregate: 'incomplete', assemblies: ['product'], dependencies: ['product'] }]
    };

    const output = join(distRoot, product + '.cdx.json');
    const temporary = output + '.' + randomUUID();
    try {
        await writeFile(temporary, JSON.stringify(bom, null, 2) + '\n');
        await rename(temporary, output);
    } finally {
        await rm(temporary, { force: true });
    }
    log.success(`Wrote ${output} (${files.length} distribution files).`);
}

function generateSbom() {
    const { product } = require('yargs').argv;
    return distSbom(typeof product === 'string' ? product.toLowerCase() : product);
}

generateSbom.description = 'Write a staged product file and vendor inventory to build/dist/<product>.cdx.json.';
generateSbom.flags = { '--product': Object.keys(products).join(', ') + ' (default: highcharts)' };
task('dist-sbom', generateSbom);

module.exports = { distSbom };
