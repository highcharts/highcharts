import * as Highcharts from 'highcharts';
import 'highcharts/modules/gantt';

test_borderRadius();
test_xrangeDateStrings();

/**
 * Tests a percentage `borderRadius` on gantt and xrange, as on column. #25548
 */
function test_borderRadius() {
    const gantt: Highcharts.PlotGanttOptions = { borderRadius: '50%' };
    const xrange: Highcharts.PlotXrangeOptions = { borderRadius: '50%' };
}

/**
 * Tests date strings as xrange `x` and `x2`, as on Gantt `start` and `end`.
 * #25821
 */
function test_xrangeDateStrings() {
    const point: Highcharts.XrangePointOptionsObject = {
        x: '2024-01-01',
        x2: '2024-01-05'
    };
    const pointOptions: Highcharts.PointOptionsObject = {
        x2: '2024-01-05'
    };
}
