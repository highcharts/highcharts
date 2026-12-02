/*
 * Copyright (C) Highsoft AS
 */

import { createRequire } from 'node:module';

const autoload = createRequire(import.meta.url)('./core-autoload-pins.json');
const exportResolution = 'Uses a preloaded browser global or fetches the script from the configured exporting.libURL.';
const autoloadRoutes = [
    { mode: 'relative-esm-import', directory: 'esm/', extension: '.js' },
    { mode: 'relative-esm-import', directory: 'esm/', extension: '.src.js' },
    { mode: 'script-tag', directory: '', extension: '.js' },
    { mode: 'script-tag', directory: '', extension: '.src.js' }
];
const autoloadUnresolved = [
    'Loader.use accepts additional targets.',
    'Loader.setRoot accepts a user-supplied root and extension.',
    'External deployment paths and the bytes served there require deployment evidence.',
    'Imports from the standalone Loader.js depend on the consuming layout and root.'
];

const loaders = [{
    path: 'Extensions/Exporting/Exporting.js',
    modern: '6e9abfbabb494d252a3dfa208fca91fe2ea3d683de9aad8f7006ab98469c9cbd',
    legacy: '2ba1d93a3f7945ba65f8d9b22b27b359ec812f3b1312769deb8c5ee5fee4c742',
    targets: ['canvg.js'],
    resolution: exportResolution,
    activation: 'Image export using the canvg fallback, when canvg is absent from the browser global.'
}, {
    path: 'Extensions/OfflineExporting/OfflineExporting.js',
    modern: 'd4d2220bae443e2931772d610f52d7ad862d1b700d580a4927f686aa2c471d2d',
    legacy: 'e66591e04b83c739bbeedf86fb91b5c91e8a67df7be2fb4da9784ff90cefa6bc',
    targets: ['jspdf.js', 'svg2pdf.js'],
    resolution: exportResolution,
    activation: 'Local PDF export when jsPDF or svg2pdf is absent from the browser global.'
}, {
    path: 'Maps/GeoJSONComposition.js',
    modern: '8bdb1205981ecd95bdec001d9efa521ed01998a84e98d537bbf3b7c455be4c97',
    legacy: 'b751165918352d7b525f47a3736fb263bf8726959f6d6843b95b00c8d4d9fe8b',
    targets: ['proj4'],
    activation: 'Legacy coordinate transforms that specify a projection.',
    resolution: 'Uses the provider supplied in chart.proj4 or window.proj4.'
}, {
    path: 'Extensions/Autoload/Loader.js',
    modern: 'fceeeaa7f4e9d4698952ce51fe8734f429b5321a31b1b6f5621b6606c5921102',
    targets: ['Highcharts modules', 'Highcharts stylesheets'],
    activation: 'The autoload chart factories select files according to the chart configuration.',
    resolution: 'Imports modules for a relative root, or loads scripts and stylesheets from the selected root.'
}];

function autoloadProof(digests, prefix) {
    function checkedMember(path, expected, present = true) {
        const location = prefix + path;
        const observed = digests.get(location);
        if (present && observed === expected) {
            return { location, sha256: expected, status: 'eligible' };
        }
        if (!observed) {
            return { location, status: 'missing' };
        }
        return { location, status: 'unverified', observedSha256: observed, ...(present && { expectedSha256: expected }) };
    }

    function candidate(path) {
        const [digest, zipPresent] = autoload.files[path];
        return checkedMember(path, digest, !prefix || zipPresent);
    }

    const mapping = checkedMember(autoload.mapping.path, autoload.mapping.sha256);
    const common = { version: autoload.version, mapping, unresolved: autoloadUnresolved };
    if (mapping.status !== 'eligible') {
        return { ...common, status: 'unavailable', reason: 'The packed dependency mapping is missing or differs from the release.' };
    }
    const routes = autoloadRoutes.map(({ mode, directory, extension }) => {
        const path = directory + 'highcharts-autoload' + extension;
        const caller = checkedMember(path, autoload.callers[path]);
        return {
            mode,
            extension,
            caller,
            ...(caller.status === 'eligible' && {
                candidates: autoload.modules.map(module => candidate(directory + module + extension))
            })
        };
    });
    return {
        ...common,
        status: 'conditional',
        resolution: 'Candidates apply when the bundled caller and its targets are served in the recorded archive layout.',
        optionMappings: autoload.mapping.options,
        factoryTargets: autoload.factoryTargets,
        routes,
        stylesheets: {
            mode: 'script-tag',
            ...(routes.some(({ mode, caller }) => mode === 'script-tag' && caller.status === 'eligible') && {
                candidates: autoload.cssTargets.map(candidate)
            }),
            relativeEsm: 'skipped'
        }
    };
}

export function coreRuntimeRequirements(channel, files, version) {
    const digests = new Map(files);
    const requirements = [];
    const prefix = channel === 'zip' ? 'code/' : '';
    for (const { path, modern, legacy, targets, activation, resolution } of loaders) {
        const callers = [
            [prefix + 'es-modules/' + path, modern],
            [prefix + 'es5/es-modules/' + path, legacy]
        ].filter(([location, digest]) => digest && digests.get(location) === digest);
        if (callers.length) {
            requirements.push({
                callers: callers.map(([location, sha256]) => ({ location, sha256 })),
                targets,
                activation,
                resolution,
                ...(path === 'Extensions/Autoload/Loader.js' && version === autoload.version &&
                    digests.get(prefix + autoload.loader.path) === autoload.loader.sha256 && {
                    autoload: autoloadProof(digests, prefix)
                })
            });
        }
    }
    return requirements;
}
