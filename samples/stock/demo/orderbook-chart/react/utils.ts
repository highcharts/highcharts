import type { BidsAsksObject } from './types';

function getRandomNumber(min: number, max: number): number {
    return Math.round(Math.random() * (max - min)) + min;
}

export function generateBidAndAskData(
    n: number
): [BidsAsksObject[], BidsAsksObject[]] {
    const data: [BidsAsksObject[], BidsAsksObject[]] = [[], []];
    let bidPrice = getRandomNumber(29000, 30000),
        askPrice = bidPrice + 0.5;
    for (let i = 0; i < n; i++) {
        bidPrice -= i * getRandomNumber(8, 10);
        askPrice += i * getRandomNumber(8, 10);
        data[0].push({
            x: i,
            y: (i + 1) * getRandomNumber(70000, 110000),
            price: bidPrice
        });

        data[1].push({
            x: i,
            y: (i + 1) * getRandomNumber(70000, 110000),
            price: askPrice
        });
    }
    return data;
}
