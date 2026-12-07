// Math helpers
export const mathUtils = {
    quantile: (sortedValues: number[], q: number) => {
        const pos = (sortedValues.length - 1) * q,
            base = Math.floor(pos),
            rest = pos - base;
        if (sortedValues[base + 1] === undefined) {
            return sortedValues[base];
        }
        return (
            sortedValues[base] +
            rest * (sortedValues[base + 1] - sortedValues[base])
        );
    },
    stdDev: (arr: number[]) => {
        const mean = arr.reduce((a, b) => a + b) / arr.length;
        return Math.sqrt(
            arr.map(x => Math.pow(x - mean, 2)).reduce((a, b) => a + b) /
                arr.length
        );
    },
    gaussian: (u: number) =>
        (1 / Math.sqrt(2 * Math.PI)) * Math.exp(-0.5 * u * u)
};

// Generate the kernel density estimate (the violin shape) and the
// five-number summary for each category.
export function generateViolinData(step: number, sortedDataArrays: number[][]) {
    let globalMin = Infinity,
        globalMax = -Infinity;

    const stats: number[][] = [];

    sortedDataArrays.forEach(sortedValues => {
        if (!sortedValues.length) {
            return;
        }
        const min = sortedValues[0],
            max = sortedValues[sortedValues.length - 1];
        if (min < globalMin) {
            globalMin = min;
        }
        if (max > globalMax) {
            globalMax = max;
        }
        stats.push([
            min,
            mathUtils.quantile(sortedValues, 0.25),
            mathUtils.quantile(sortedValues, 0.5),
            mathUtils.quantile(sortedValues, 0.75),
            max
        ]);
    });

    // Add a little breathing room so the violins narrow out to 0.
    globalMin = Math.floor(globalMin) - 10;
    globalMax = Math.ceil(globalMax) + 10;

    const xiData: number[] = [];
    for (let i = globalMin; i <= globalMax; i += step) {
        xiData.push(i);
    }

    const results: number[][][] = [];
    let maxDensity = 0;

    sortedDataArrays.forEach(sortedValues => {
        if (!sortedValues.length) {
            results.push([]);
            return;
        }
        const bandwidth = Math.max(
            1.06 *
                mathUtils.stdDev(sortedValues) *
                Math.pow(sortedValues.length, -0.2),
            step * 2
        );

        const seriesData: number[][] = [];
        xiData.forEach(x => {
            let sum = 0;
            for (let i = 0; i < sortedValues.length; i++) {
                sum += mathUtils.gaussian((x - sortedValues[i]) / bandwidth);
            }
            const y = (1 / (sortedValues.length * bandwidth)) * sum;
            if (y > maxDensity) {
                maxDensity = y;
            }
            seriesData.push([-y, y]);
        });
        results.push(seriesData);
    });

    // Normalize the density values. 0.4 is the maximum half-width extending
    // from the center line, so violins in adjacent categories (spaced by 1)
    // keep a 0.2 gap between them.
    const scale = 0.4 / (maxDensity || 1);
    const scaledResults = results.map((series, index) =>
        series.map(point => [
            point[0] * scale + index,
            point[1] * scale + index
        ])
    );

    return { xiData, results: scaledResults, stats };
}
