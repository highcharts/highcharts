/*
 * Copyright (C) Highsoft AS
 */
export function inventory(name, artifact, components, dependencies) {
    return {
        bomFormat: 'CycloneDX',
        specVersion: '1.6',
        version: 1,
        metadata: {
            component: {
                type: 'library',
                'bom-ref': 'product',
                name,
                version: artifact.version,
                supplier: { name: 'Highsoft AS' },
                hashes: [{ alg: 'SHA-256', content: artifact.sha256 }]
            }
        },
        components,
        dependencies,
        compositions: [{ aggregate: 'incomplete', assemblies: ['product'], dependencies: ['product'] }]
    };
}
