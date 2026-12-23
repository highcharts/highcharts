/* *
 *
 *  (c) 2010-2026 Highsoft AS
 *  Author: Torstein Honsi
 *
 *  A commercial license may be required depending on use.
 *  See www.highcharts.com/license
 *
 *
 * */

'use strict';

/* *
 *
 *  Imports
 *
 * */

import type ColorString from './ColorString';
import type { PaletteOptions } from './PaletteOptions';
import type SVGRenderer from '../Renderer/SVG/SVGRenderer';

import Color from './Color.js';
import H from '../Globals.js';
const { charts } = H;
import PaletteDefaults from './PaletteDefaults.js';
import {
    diffObjects,
    extend,
    isString,
    objectEach,
    merge
} from '../../Shared/Utilities.js';

/* *
 *
 *  Declarations
 *
 * */
declare module '../Chart/ChartBase' {
    interface ChartBase {
        palette: Palette|undefined;
    }
}

type CSSVars = {
    light: { [key: string]: string };
    dark: { [key: string]: string };
};

/* *
 *
 *  Constants
 *
 * */

const defaultColors: Array<ColorString> = [
    '#2caffe',
    '#544fc5',
    '#00e272',
    '#fe6a35',
    '#6b8abc',
    '#d568fb',
    '#2ee0ca',
    '#fa4b42',
    '#feb56a',
    '#91e8e1'
];

const defaultDarkOverrideColors: Array<ColorString|null> = [
    null, // Use the same color for the first item in dark mode
    '#00e272',
    '#efdf00'
];

/* *
 * Build the text content for the style tag
 */
const getStyles = (
    specifier: string,
    { light, dark }: CSSVars
): string => {

    let legacy = '',
        lightDark = '';

    objectEach(light, (value, key): void => {
        const declaration = `  ${key}: ${value};\n`;
        legacy += declaration;
        lightDark += value === dark[key] ? declaration :
            `  ${key}: light-dark(${value}, ${dark[key]});\n`;
    });

    return `${specifier} {
${legacy}
}
@supports (color: light-dark(#fff, #000)) {
  ${specifier} {
${lightDark}
  }
}
.highcharts-container {
  color-scheme: var(--highcharts-color-scheme, light dark);
}
.highcharts-light {
  --highcharts-color-scheme: light;
}
.highcharts-dark {
  --highcharts-color-scheme: dark;
}`;
};

/* *
 *
 *  Class
 *
 * */

/* eslint-disable valid-jsdoc */

/**
 * A Palette class holding the palette colors and lifecycle methods for each
 * chart.
 *
 * @class
 * @name Highcharts.Palette
 *
 * @param {Highcharts.Chart} chart
 *        The chart instance
 * @param {Highcharts.PaletteOptions} options
 *        Palette options
 */
export default class Palette {

    public defaultOptions: PaletteOptions = PaletteDefaults;
    public options: PaletteOptions = merge(PaletteDefaults);
    public renderer: SVGRenderer;
    public cssVars: CSSVars = { light: {}, dark: {} };

    /* *
     *
     *  Constructor
     *
     * */

    public constructor(
        renderer: SVGRenderer,
        options: PaletteOptions
    ) {
        this.renderer = renderer;
        this.update(options);
    }

    /**
     * Inject the CSS for the palette into the document head or chart
     * container.
     *
     * @internal
     *
     * @param {Highcharts.PaletteOptions} options
     *        Palette options
     */
    public injectCSS(
        options: PaletteOptions
    ): void {
        const { renderer, defaultOptions } = this,
            { ownerDocument } = renderer.box,
            { head } = ownerDocument,
            defsElement = renderer.defs.element,
            optionsDiff = diffObjects(options, defaultOptions);

        // Color scheme alone isn't considered a specific palette change, since
        // it just taps into the global palette CSS.
        delete optionsDiff.colorScheme;
        const hasSpecificPalette = Object.keys(optionsDiff).length > 0 ||
            // Shadow root requires the palette to be attached to the defs
            'host' in defsElement.getRootNode();

        for (const parent of [head, defsElement]) {
            const isGlobal = parent === head,
                separateDefaults = isGlobal && hasSpecificPalette;
            let style = parent.querySelector<HTMLStyleElement>(
                'style.highcharts-palette'
            );

            if (isGlobal && H.isDirtyPalette) {
                style?.remove();
                style = null;
                H.isDirtyPalette = false;
            }

            if (!isGlobal && !hasSpecificPalette) {
                style?.remove();
                continue;
            }
            if (separateDefaults && style) {
                continue;
            }

            const paletteOptions = isGlobal ? defaultOptions : options,
                cssVars: CSSVars = separateDefaults ?
                    { light: {}, dark: {} } : this.cssVars,
                colorCount = Math.max(
                    paletteOptions.colors?.length || 0,
                    defaultColors.length
                );

            let colorScheme: 'light' | 'dark' = 'light';

            const addKebab = (color: unknown, key: string): void => {
                if (isString(color)) {
                    // Kebab-case the key. Sequences of numbers should be kept
                    // but with a preceding dash.
                    key = key.replace(
                        /[A-Z]|\d+/g,
                        (match): string => `-${match.toLowerCase()}`
                    );
                    cssVars[colorScheme][`--highcharts-${key}`] = color;
                }
            };

            for (const cScheme of ['light', 'dark'] as const) {
                const paletteColors = paletteOptions[cScheme] || {},
                    neutralColor = new Color(paletteColors.neutralColor || ''),
                    backgroundColor = new Color(
                        paletteColors.backgroundColor || ''
                    ),
                    highlightColor = new Color(
                        paletteColors.highlightColor || ''
                    );

                colorScheme = cScheme;

                // Extended data colors per scheme
                for (let i = 0; i < colorCount; i++) {
                    const color =
                        // 1. priority to scheme-specific colors
                        paletteColors.colors?.[i] ||
                        // 2. then fall back to palette-level colors
                        paletteOptions.colors?.[i] ||
                        // 3. then fall back to dark default colors
                        (cScheme === 'dark' && defaultDarkOverrideColors[i]) ||
                        // 4. finally, use default colors
                        defaultColors[i];
                    addKebab(color || '#888a', `color${i}`);
                }

                // The rest are stored as named properties
                objectEach(paletteColors, addKebab);

                for (const fraction of [3, 5, 10, 20, 40, 60, 80, 100]) {
                    addKebab(
                        backgroundColor.tweenTo(neutralColor, fraction / 100),
                        `neutralColor${fraction}`
                    );
                    addKebab(
                        backgroundColor.tweenTo(highlightColor, fraction / 100),
                        `highlightColor${fraction}`
                    );
                }

                // Default to the light scheme, the dark scheme doesn't define
                // all colors.
                if (cScheme === 'light') {
                    extend(cssVars.dark, cssVars.light);
                }
            }

            if (isGlobal && style) {
                continue;
            }

            if (!style) {
                style = ownerDocument.createElement('style');
                style.nonce = 'highcharts';
                style.className = 'highcharts-palette';
                // Add it as the first element of the parent so that users can
                // override it with their own styles if needed.
                parent.prepend(style);
            }

            style.textContent = getStyles(
                isGlobal ? ':root' :
                    `*[data-highcharts-chart="${renderer.chartIndex}"]`,
                cssVars
            );
        }
    }

    /**
     * Update the palette with new options. May be called directly as
     * `chart.palette.update()` or indirectly from `chart.update({ palette })`.
     *
     * @function Highcharts.Palette#update
     *
     * @param {Highcharts.PaletteOptions} options
     *        New palette options
     */
    public update(
        options: PaletteOptions
    ): void {
        const renderTo = this.renderer.box.parentElement,
            chart = charts?.[this.renderer.chartIndex];

        options = merge(true, this.options, options);

        if (chart) {
            chart.options.palette = options;
        }

        if (options.injectCSS !== false) {
            this.injectCSS(options);
        }

        if (renderTo) {
            if (
                isString(options.colorScheme) &&
                ['light', 'dark', 'inherit'].includes(options.colorScheme)
            ) {
                renderTo.style.colorScheme = options.colorScheme;
            } else {
                renderTo.style.removeProperty('color-scheme');
            }
        }
    }

}
