export function getQuarterRange(data: number[][]): {
    minRate: number | null;
    maxRate: number | null;
} {
    const startDate = new Date(data[data.length - 1][0]);
    let minRate: number | null = null,
        maxRate: number | null = null,
        date: number,
        rate: number,
        index: number;

    startDate.setUTCMonth(startDate.getUTCMonth() - 3); // a quarter of a year
    // before last data point

    const startPeriod = Date.UTC(
        startDate.getUTCFullYear(),
        startDate.getUTCMonth(),
        startDate.getUTCDate()
    );

    for (index = data.length - 1; index >= 0; index = index - 1) {
        date = data[index][0]; // data[i][0] is date
        rate = data[index][1]; // data[i][1] is stock price
        if (date < startPeriod) {
            break; // stop measuring highs and lows
        }
        if (maxRate === null || rate > maxRate) {
            maxRate = rate;
        }
        if (minRate === null || rate < minRate) {
            minRate = rate;
        }
    }

    return { minRate, maxRate };
}
