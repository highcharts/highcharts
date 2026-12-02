/*
 * Copyright (C) Highsoft AS
 */

import { createRequire } from 'node:module';

const autoload = createRequire(import.meta.url)('./core-autoload-pins.json');
const fontsEndpoint = 'https://fonts.googleapis.com/css?family=';
const exportEndpoint = 'https://export-svg.highcharts.com';

function fontStylesheet(theme, family) {
    return {
        kind: 'stylesheet',
        url: fontsEndpoint + family,
        activation: `Applying the ${theme} JavaScript theme inserts a font stylesheet link.`
    };
}

const themeRoutes = [{
    resources: [fontStylesheet('Dark Unica', 'Unica+One')],
    callers: {
        'es-modules/Extensions/Themes/DarkUnica.js': '0dc605459319ae38bf98fb60da04f0ffe01b49aab32fdbc06bd283e5eb2a2d1b',
        'themes/dark-unica.js': 'db78ec332e958e6bcae9f7450a979b494f26643479593b543e68becb5c1e0eb8',
        'themes/dark-unica.src.js': 'a0c88de3a9adee85ade53d8240f663942db644f06be0772af27af37bbc327beb',
        'esm/themes/dark-unica.js': '4878dc84ad3e18ef0a5e6c13d8e4780a8b8bd8eac3e8224d50dbe3ff82752762',
        'esm/themes/dark-unica.src.js': '66fdc742c75e09204f094397c6e49a21375f1a631834919a0d7f8bb14959cad5',
        'es5/es-modules/Extensions/Themes/DarkUnica.js': '47a78630b8a6dc568684d42f2de1d928b3ebe6f19378307e750958e8d0a14dad',
        'es5/themes/dark-unica.js': 'c5bbe778e92244bb311d10e8e4e50a5a71238c5c5b6250aca2098f50ec971289',
        'es5/themes/dark-unica.src.js': '965c323b134bf0188f387d7a7cff9512ceeb9ad7158e122dd59dcdb36f16622a'
    }
}, {
    resources: [fontStylesheet('Grid Light', 'Dosis:400,600')],
    callers: {
        'es-modules/Extensions/Themes/GridLight.js': 'c74e54823a29bce08dbe6899ee1a10447aa94e7129501b5c5773c33ff49d35ed',
        'themes/grid-light.js': '2a3f8d5b3035dec5b4e1ed6fd3de65350bd826366fbde14f9d7ae736785faec7',
        'themes/grid-light.src.js': 'd8d21c1124f893b42881109d284a62432e527d454d06456a3b121d15f32ce17b',
        'esm/themes/grid-light.js': '2806952201db6d6e6e853bc6ff93e0d1698459cfa4041a93309436ab966f61cd',
        'esm/themes/grid-light.src.js': '0f874caccaf7afddb8622f7b95da234f1ae9375a23969375f693ea501aa58f0f',
        'es5/es-modules/Extensions/Themes/GridLight.js': '8158060d63a46aa7081c61dcb97468958614732092d2f0f047ba70a601a549d6',
        'es5/themes/grid-light.js': 'd44c1a2249715d5e2f42bb7b6746c1510e42c3128b455c344ded91acd6b88e7d',
        'es5/themes/grid-light.src.js': '8c96cf06b3afd4134518c0e4f0d8daae6dc42631aad4b73a4654eafbf4fbf311'
    }
}, {
    resources: [
        fontStylesheet('Sand Signika', 'Signika:400,700'), {
            kind: 'image',
            url: 'https://www.highcharts.com/samples/graphics/sand.png',
            activation: 'The Sand Signika JavaScript theme sets the chart container background.'
        }
    ],
    callers: {
        'es-modules/Extensions/Themes/SandSignika.js': 'c0114ec555908e7d2dc513a6f56b786e3d1157a3d03410317bfb66a30019d089',
        'themes/sand-signika.js': '447e56c971512578850c2f2d9d64f54aaf8e94f8b756e075e4831846630d4dc6',
        'themes/sand-signika.src.js': 'fdcd4bbd5c120b09a8b1d255876994586d2a2c22a54efe363be5af2521fd8dd1',
        'esm/themes/sand-signika.js': '7555587001f4e446d0c0b373416e7a182e24006325fae3322b84a67f7b4708e4',
        'esm/themes/sand-signika.src.js': '29d2ee86b35d0db04088c8c7d1b304f5c98094c7827bc7c89940d048428f6d5b',
        'es5/es-modules/Extensions/Themes/SandSignika.js': 'fe245f31923ec16e45ca7e0f8f27a22166e16c767d7c2180e89e8ad5cff978a2',
        'es5/themes/sand-signika.js': '77143a10fb1049c01fc8a18d9cecc05482e76458c7d8efe3c33895df825a70b8',
        'es5/themes/sand-signika.src.js': 'b643423441714722ff8f6ea03e77d83886c2c1d75e0536ab2b309866aaab26ce'
    }
}];

const exportingEsmPath = 'es-modules/Extensions/Exporting/Exporting.js';
const exportingEs5Path = 'es5/es-modules/Extensions/Exporting/Exporting.js';
const exportingCallers = {
    [exportingEsmPath]: '6e9abfbabb494d252a3dfa208fca91fe2ea3d683de9aad8f7006ab98469c9cbd',
    [exportingEs5Path]: '2ba1d93a3f7945ba65f8d9b22b27b359ec812f3b1312769deb8c5ee5fee4c742'
};
const exportRoute = {
    resources: [{
        kind: 'export-service',
        url: exportEndpoint,
        urlTemplate: exportEndpoint + '?v=${H.version}',
        activation: 'Server export or automatic PDF fallback from failed local export, when exporting.url retains its default.'
    }],
    callers: {
        [exportingEsmPath]: exportingCallers[exportingEsmPath],
        'modules/exporting.js': '0fb0333e6e628c185e4bcd546909c7eee3fc3de0064bdf13c80036b9f0f85e99',
        'modules/exporting.src.js': '6a47325d95c5d3d6eeef7a29e766d6b0dd9a1bf1d4553880ed9939b0bc594c72',
        'esm/modules/exporting.js': 'c0694d8ebfd5bb8bef466f1fd16c4913daf45cf3166f441484fc4f9f22307d6f',
        'esm/modules/exporting.src.js': '07cb99f960418b540b4e40f277a5f6f8eb061016808eed5be2fbf29bb0f43e86',
        [exportingEs5Path]: exportingCallers[exportingEs5Path],
        'es5/modules/exporting.js': 'd62a2d01d4fd7c38ab9c0fd51b50b7288138f541c0b8ddacfc74fcd9aa07cbbf',
        'es5/modules/exporting.src.js': 'ddbc3403d51b8c403c82e047f64d9d967bfe3500abd45b02b8a69b26e4bec1a7'
    },
    configuration: {
        [exportingEsmPath]: [{
            path: 'es-modules/Extensions/Exporting/ExportingDefaults.js',
            sha256: 'f8ed68de00708abd9a437ec644939508f7283310268e1c88fb5888488211e19e'
        }],
        [exportingEs5Path]: [{
            path: 'es5/es-modules/Extensions/Exporting/ExportingDefaults.js',
            sha256: '978be4094ccc76f5f895d1e0ea4f9f77fe65fc6c526064e5c2455236b09bd830'
        }]
    }
};

const googleSheetsUrl = 'https://sheets.googleapis.com/v4/spreadsheets';
const googleRoutes = [{
    resources: [{
        kind: 'spreadsheet-data',
        url: googleSheetsUrl,
        urlTemplate: googleSheetsUrl + '/{spreadsheetKey}/values/{range}?alt=json&{formatOptions}&prettyPrint=false&key={apiKey}',
        credentialParameter: 'key',
        activation: 'The configured Google Sheets connector loads spreadsheet values.'
    }],
    callers: {
        'es-modules/Data/Connectors/GoogleSheetsConnector.js': '2f1d9f6cf631cbe4a44896499527902fc67b7fcc0b02a66ac72c5249198f82ba',
        'es5/es-modules/Data/Connectors/GoogleSheetsConnector.js': 'b46c21994d85e3f671541b087f2a60f1765248b2853c19099d16fc81cf597e3e'
    }
}, {
    resources: [{
        kind: 'spreadsheet-data',
        url: googleSheetsUrl,
        urlTemplate: googleSheetsUrl + '/{spreadsheetKey}/values/{range}/?alt=json&majorDimension=COLUMNS&' +
            'valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING&key={apiKey}',
        credentialParameter: 'key',
        activation: 'The configured legacy Data module loads spreadsheet values by XHR.'
    }],
    callers: {
        'es-modules/Extensions/Data.js': 'd4618da3271117481e07a20971725426f13e525383c2ed4eee055d90f54171ac',
        'es5/es-modules/Extensions/Data.js': '76a614b4a93d7baa7c4750c7ce0d7b94f09b5519c3b2c47079c5201b0e2644b2'
    }
}];

const tileCaller = 'Series/TiledWebMap/TiledWebMapSeries.js';
const tileRegistry = 'Maps/TilesProviders/TilesProviderRegistry.js';
const tileLayouts = [
    {
        prefix: 'es-modules/',
        caller: '8ff5c4dd51272be07ab3b6f19983fc9d9391799196a7764d481218302a44027e',
        registry: '692c0d16889cf769f758a9857081a4683e7db1955575ad9afb7991f24747416a'
    }, {
        prefix: 'es5/es-modules/',
        caller: '98fd3d8ac60602d096ac3cfaa0e1bdffaf212bf62f29e202814d0be28821b169',
        registry: '52ddca07181e1f73f7927ecf72dabf1112c9ba6569e5a026afb8160715ba9f2a'
    }
];

const tileProviders = [
    {
        name: 'Esri',
        source: 'Maps/TilesProviders/Esri.js',
        sha256: ['4a9559fdeabd542120184ba65086e93c7c8049acbad83313a908c024abd00c5f', '1d72f293316ef532fc696e48dea3216372239b8cd21d70a9f53598971182090f'],
        templates: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
            'https://server.arcgisonline.com/ArcGIS/rest/services/Specialty/DeLorme_World_Base_Map/MapServer/tile/{z}/{y}/{x}',
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}',
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}',
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}',
            'https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}',
            'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
            'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
        ]
    },
    {
        name: 'LimaLabs',
        source: 'Maps/TilesProviders/LimaLabs.js',
        sha256: ['21aba337d27887a1f4b13e5f7675fe83c5037e102f44795f323cd0c9503da537', '0a45f332e9eea7a6faad48b9fe65d3de70db0a6b57f2856ae4d3b0421a308393'],
        templates: [
            'https://cdn.lima-labs.com/{zoom}/{x}/{y}.png?api={apikey}'
        ]
    },
    {
        name: 'OpenStreetMap',
        source: 'Maps/TilesProviders/OpenStreetMap.js',
        sha256: ['9e521d0ca3244e551fb035b2bcdd2a37075c8f91f1851e230bb94e2980b57649', 'c0e21defcf748c26bb8c593646ec5ea8637a58e3262f545d28f144804888ae4c'],
        templates: [
            'https://tile.openstreetmap.org/{zoom}/{x}/{y}.png',
            'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
            'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png'
        ]
    },
    {
        name: 'Stamen',
        source: 'Maps/TilesProviders/Stamen.js',
        sha256: ['40c9db9d7ebee71e35fabf8bb58141974853357575897e6b4a10039556040d94', '70c630a14b4c15d072b7bd03ddde055514d01ad22c7dd18db3600f7fb0445803'],
        templates: [
            'https://stamen-tiles-{s}.a.ssl.fastly.net/toner/{z}/{x}/{y}.png',
            'https://stamen-tiles-{s}.a.ssl.fastly.net/toner-background/{z}/{x}/{y}.png',
            'https://stamen-tiles-{s}.a.ssl.fastly.net/toner-lite/{z}/{x}/{y}.png',
            'https://stamen-tiles-{s}.a.ssl.fastly.net/terrain/{z}/{x}/{y}.png',
            'https://stamen-tiles-{s}.a.ssl.fastly.net/terrain-background/{z}/{x}/{y}.png',
            'https://stamen-tiles-{s}.a.ssl.fastly.net/watercolor/{z}/{x}/{y}.png'
        ]
    },
    {
        name: 'Thunderforest',
        source: 'Maps/TilesProviders/Thunderforest.js',
        sha256: ['67059d247ceba2a1b8a014b4c8e58f6f82816c496688eaedbf502baf71d25588', '3cd552e18dd259e10df26cde1fc7612a5d1338ec243d529cd814708f605b7737'],
        templates: [
            'https://{s}.tile.thunderforest.com/cycle/{z}/{x}/{y}.png?apikey={apikey}',
            'https://{s}.tile.thunderforest.com/transport/{z}/{x}/{y}.png?apikey={apikey}',
            'https://{s}.tile.thunderforest.com/transport-dark/{z}/{x}/{y}.png?apikey={apikey}',
            'https://{s}.tile.thunderforest.com/spinal-map/{z}/{x}/{y}.png?apikey={apikey}',
            'https://{s}.tile.thunderforest.com/landscape/{z}/{x}/{y}.png?apikey={apikey}',
            'https://{s}.tile.thunderforest.com/outdoors/{z}/{x}/{y}.png?apikey={apikey}',
            'https://{s}.tile.thunderforest.com/pioneer/{z}/{x}/{y}.png?apikey={apikey}',
            'https://{s}.tile.thunderforest.com/mobile-atlas/{z}/{x}/{y}.png?apikey={apikey}',
            'https://{s}.tile.thunderforest.com/neighbourhood/{z}/{x}/{y}.png?apikey={apikey}'
        ]
    },
    {
        name: 'USGS',
        source: 'Maps/TilesProviders/USGS.js',
        sha256: ['d079e63f41dacc82c29a5deb0abc7aec2c18428c328f84f0130fef5c7b9e8a65', '6ece6297157493404ea57f310eac711d5b1d349155c894749ccaae7855eb20d0'],
        templates: [
            'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',
            'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',
            'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryTopo/MapServer/tile/{z}/{y}/{x}'
        ]
    }
];

const tileRoutes = tileLayouts.flatMap(({ prefix, caller, registry }, layout) => tileProviders.map(provider => ({
    resources: provider.templates.map(urlTemplate => {
        const credentialParameter = /[?&](api(?:key)?)=\{apikey\}/u.exec(urlTemplate)?.[1];
        return {
            kind: 'map-tile',
            urlTemplate,
            ...(credentialParameter && { credentialParameter }),
            activation: `Tiled Web Map selects the built-in ${provider.name} provider and theme without an explicit tile URL.`
        };
    }),
    callers: { [prefix + tileCaller]: caller },
    configuration: {
        [prefix + tileCaller]: [
            { path: prefix + tileRegistry, sha256: registry },
            { path: prefix + provider.source, sha256: provider.sha256[layout] }
        ]
    }
})));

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
    callers: exportingCallers,
    targets: ['canvg.js'],
    resolution: exportResolution,
    activation: 'Image export using the canvg fallback, when canvg is absent from the browser global.'
}, {
    callers: {
        'es-modules/Extensions/OfflineExporting/OfflineExporting.js': 'd4d2220bae443e2931772d610f52d7ad862d1b700d580a4927f686aa2c471d2d',
        'es5/es-modules/Extensions/OfflineExporting/OfflineExporting.js': 'e66591e04b83c739bbeedf86fb91b5c91e8a67df7be2fb4da9784ff90cefa6bc'
    },
    targets: ['jspdf.js', 'svg2pdf.js'],
    resolution: exportResolution,
    activation: 'Local PDF export when jsPDF or svg2pdf is absent from the browser global.'
}, {
    callers: {
        'es-modules/Maps/GeoJSONComposition.js': '8bdb1205981ecd95bdec001d9efa521ed01998a84e98d537bbf3b7c455be4c97',
        'es5/es-modules/Maps/GeoJSONComposition.js': 'b751165918352d7b525f47a3736fb263bf8726959f6d6843b95b00c8d4d9fe8b'
    },
    targets: ['proj4'],
    activation: 'Legacy coordinate transforms that specify a projection.',
    resolution: 'Uses the provider supplied in chart.proj4 or window.proj4.'
}, {
    callers: { [autoload.loader.path]: autoload.loader.sha256 },
    targets: ['Highcharts modules', 'Highcharts stylesheets'],
    activation: 'The autoload chart factories select files according to the chart configuration.',
    resolution: 'Imports modules for a relative root, or loads scripts and stylesheets from the selected root.',
    checkAutoload: true
}];

function matchingCallers(callers, digest) {
    return Object.entries(callers).filter(([path, sha256]) => digest(path) === sha256);
}

function autoloadProof(digest, prefix) {
    function checkedMember(path, expected, present = true) {
        const location = prefix + path;
        const observed = digest(path);
        if (present && observed === expected) {
            return { location, sha256: expected, status: 'eligible' };
        }
        if (!observed) {
            return { location, status: 'missing' };
        }
        return { location, status: 'unverified', observedSha256: observed, ...(present && { expectedSha256: expected }) };
    }

    function candidate(path) {
        const [sha256, zipPresent] = autoload.files[path];
        return checkedMember(path, sha256, !prefix || zipPresent);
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

function coreRuntimeRequirements(digest, prefix, version) {
    const requirements = [];
    for (const { callers: pins, targets, activation, resolution, checkAutoload } of loaders) {
        const callers = matchingCallers(pins, digest);
        if (callers.length) {
            requirements.push({
                callers: callers.map(([path, sha256]) => ({ location: prefix + path, sha256 })),
                targets,
                activation,
                resolution,
                ...(checkAutoload && version === autoload.version && {
                    autoload: autoloadProof(digest, prefix)
                })
            });
        }
    }
    return requirements;
}

function addCoreRuntimeUrls(components, digest, prefix, channel, version) {
    if (version !== '13.1.1' || (channel !== 'npm' && channel !== 'zip')) {
        return [];
    }
    const refs = new Map(components.map(component => [component['bom-ref'], component]));
    const evidence = new Map();
    for (const { resources, callers, configuration } of [...themeRoutes, exportRoute, ...googleRoutes, ...tileRoutes]) {
        for (const [path, sha256] of matchingCallers(callers, digest)) {
            if (channel === 'npm' && path.startsWith('es5/')) {
                continue;
            }
            const location = prefix + path;
            const component = refs.get('highcharts:module:' + path);
            if (!component?.hashes?.some(hash => hash.alg === 'SHA-256' && hash.content === sha256) ||
                !component.evidence?.occurrences?.some(occurrence => occurrence.location === location)) {
                continue;
            }
            const pins = configuration?.[path] ?? [];
            if (pins.some(pin => digest(pin.path) !== pin.sha256)) {
                continue;
            }
            const configurationFiles = pins.map(({ path: source, sha256: expected }) =>
                ({ location: prefix + source, sha256: expected }));
            const entry = evidence.get(location) ?? { location, sha256, references: [] };
            evidence.set(location, entry);
            for (const resource of resources) {
                const reference = {
                    ...resource,
                    scope: 'optional-runtime',
                    status: 'external',
                    ...(configurationFiles.length && { configuration: configurationFiles })
                };
                entry.references.push(reference);
                (component.properties ??= []).push({
                    name: 'highcharts:module:runtime-url',
                    value: JSON.stringify(reference)
                });
                if (reference.url) {
                    (component.externalReferences ??= []).push({
                        type: 'other',
                        url: reference.url,
                        comment: reference.activation
                    });
                }
            }
        }
    }
    return [...evidence.values()];
}

export function addCoreRuntimeEvidence(components, files, channel, version) {
    const digests = new Map(files);
    const prefix = channel === 'zip' ? 'code/' : '';
    function digest(path) {
        return digests.get(prefix + path);
    }
    return {
        runtimeUrlEvidence: addCoreRuntimeUrls(components, digest, prefix, channel, version),
        runtimeRequirements: coreRuntimeRequirements(digest, prefix, version)
    };
}
