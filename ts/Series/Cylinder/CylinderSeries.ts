/* *
 *
 *  Highcharts cylinder - a 3D series
 *
 *  (c) 2010-2026 Highsoft AS
 *
 *  Author: Kacper Madej
 *
 *  Integration of this software requires a license.
 *  - For commercial use, see www.highcharts.com/license
 *  - For non-commercial, see www.highcharts.com/license-eula
 *
 *
 * */

'use strict';

/* *
 *
 *  Imports
 *
 * */

import type CylinderSeriesOptions from './CylinderSeriesOptions';

import CylinderComposition from './CylinderComposition.js';
import CylinderPoint from './CylinderPoint.js';
import CylinderSeriesDefaults from './CylinderSeriesDefaults.js';
import ColumnSeries from '../Column/ColumnSeries.js';
import SeriesRegistry from '../../Core/Series/SeriesRegistry.js';
import { extend } from '../../Shared/Utilities.js';

/* *
 *
 *  Class
 *
 * */

/**
 * The cylinder series type.
 *
 * @requires highcharts-3d
 * @requires modules/cylinder
 *
 * @class
 * @name Highcharts.seriesTypes.cylinder
 *
 * @augments Highcharts.Series
 */
class CylinderSeries extends ColumnSeries {

    /* *
     *
     *  Static Properties
     *
     * */

    /** @internal */
    public static compose = CylinderComposition.compose;

    /** @internal */
    public static defaultOptions: CylinderSeriesOptions = CylinderSeriesDefaults;

    /** @internal */
    public static optionsChain = ['column'];

    /* *
     *
     *  Properties
     *
     * */

    public data!: Array<CylinderPoint>;

    public options!: CylinderSeriesOptions;

    public points!: Array<CylinderPoint>;

}

/* *
 *
 *  Class Prototype
 *
 * */

interface CylinderSeries {
    pointClass: typeof CylinderPoint;
}

extend(CylinderSeries.prototype, {
    pointClass: CylinderPoint
});

/* *
 *
 *  Registry
 *
 * */

declare module '../../Core/Series/SeriesType' {
    interface SeriesTypeRegistry {
        cylinder: typeof CylinderSeries;
    }
}

SeriesRegistry.registerSeriesType('cylinder', CylinderSeries);

/* *
 *
 *  Default Export
 *
 * */

export default CylinderSeries;
