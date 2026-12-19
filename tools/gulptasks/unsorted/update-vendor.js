const gulp = require('gulp');

// [npm package, file in that package, filename in vendor/]
const vendorFiles = [
    ['jspdf', 'dist/jspdf.umd.js', 'jspdf.src.js'],
    ['jspdf', 'dist/jspdf.umd.min.js', 'jspdf.js'],
    ['svg2pdf.js', 'dist/svg2pdf.umd.js', 'svg2pdf.src.js'],
    ['svg2pdf.js', 'dist/svg2pdf.umd.min.js', 'svg2pdf.js'],
    ['moment', 'min/moment.min.js', 'moment.js'],
    ['moment-timezone', 'builds/moment-timezone-with-data-2012-2022.js', 'moment-timezone-with-data-2012-2022.js'],
    ['requirejs', 'require.js', 'require.js'],
    ['proj4', 'dist/proj4.js', 'proj4.js'],
    ['jquery', 'dist/jquery.min.js', 'jquery.js'],
    ['topojson-client', 'dist/topojson-client.min.js', 'topojson-client.min.js']
];

/**
 * Update the vendor files for distribution
 *
 * @return {Promise<void>}
 *         Resolves after all requested updates finish.
 */
async function updateVendor() {

    const {
        copyFile
    } = require('../../filesystem.js');

    const { mkdirSync } = require('node:fs');
    // Create the vendor folder if it doesn't exist
    mkdirSync('./vendor', { recursive: true });

    await Promise.all(vendorFiles.map(
        ([name, source, target]) => copyFile(`./node_modules/${name}/${source}`, `./vendor/${target}`)
    ));

    if (process.argv.includes('--refresh-pdf-inventory')) {
        const { refreshPdfInventory } = require('../lib/refresh-pdf-inventory');
        await refreshPdfInventory(vendorFiles);
    }
}
updateVendor.description = 'Copy installed vendor files into vendor/.';
updateVendor.flags = {
    '--refresh-pdf-inventory': 'Prepare changes to the PDF bundle inventory for manual review.'
};
gulp.task('update-vendor', updateVendor);

module.exports = { vendorFiles };
