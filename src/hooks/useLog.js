import { useState, useCallback } from 'react';

/**
 * useLog  –  lightweight event log for BLE activity.
 * Keeps the last MAX_ENTRIES entries, newest first.
 */

const MAX_ENTRIES = 120;

export function useLog() {
    const [entries, setEntries] = useState([]);

    const addLog = useCallback(({ deviceId = 'system', type = 'info', msg }) => {
        const entry = {
            id: crypto.randomUUID(),
            time: new Date(),
            deviceId,
            type,
            msg,
        };
        setEntries(prev => [entry, ...prev].slice(0, MAX_ENTRIES));
    }, []);

    const clearLog = useCallback(() => setEntries([]), []);

    return { entries, addLog, clearLog };
}
