import { useEffect, useState } from 'react';
import { generateBidAndAskData } from '../utils';

const initialData = generateBidAndAskData(10);

export function useOrderbookData(running: boolean) {
    const [data, setData] = useState(initialData);

    useEffect(() => {
        if (!running) {
            return;
        }
        const intervalId = setInterval(() => {
            setData(generateBidAndAskData(10));
        }, 200);
        return () => clearInterval(intervalId);
    }, [running]);

    return data;
}
