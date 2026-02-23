/**
 * useSimBLE  –  Drop-in simulation of useBLE for UI testing without hardware.
 *
 * Same public interface as useBLE:
 *   { chairs, connecting, connectChair, homeChair, disconnectChair }
 *
 * Behaviours:
 *  • connectChair  – waits 1.2 s then adds a virtual ESP32 chair
 *  • STATUS polling – runs on 3 s interval; adds tiny random fluctuation
 *  • homeChair     – smoothly animates all 4 axes from current → 0.0 (ease-out cubic, 5 s),
 *                    then auto-disconnects after 3 s
 *  • disconnectChair – clears timers, removes the chair
 */

import { useState, useRef, useCallback } from 'react';

const POLL_INTERVAL_MS = 3000;
const DESCENT_DURATION_MS = 5000;   // total time to animate to floor
const DESCENT_TICK_MS = 80;     // animation frame interval

let _simCounter = 0;

/** Generate 4 plausible heights (80–120 mm) */
function randomAxes() {
    return Array.from({ length: 4 }, () =>
        parseFloat((Math.random() * 40 + 80).toFixed(1))
    );
}

/** Add tiny random walk to a value, clamp to 0 */
function fluctuate(v) {
    if (v <= 0.05) return 0;
    return parseFloat(Math.max(0, v + (Math.random() - 0.5) * 0.8).toFixed(1));
}

/** Ease-out cubic: 0 → 1 */
function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
}

export function useSimBLE(onLog) {
    const [chairs, setChairs] = useState([]);
    const [connecting, setConnecting] = useState(false);

    const pollRefs = useRef({});   // deviceId → intervalId (STATUS poll)
    const descentRefs = useRef({});  // deviceId → intervalId (HOME animation)
    const startAxesRefs = useRef({}); // deviceId → axes snapshot at HOME start

    /* ── helpers ──────────────────────────────────────────────────── */
    const updateChair = useCallback((deviceId, patch) => {
        setChairs(prev =>
            prev.map(c => c.deviceId === deviceId ? { ...c, ...patch } : c)
        );
    }, []);

    const getAxes = useCallback((deviceId) => {
        // We need the axes synchronously; use a ref snapshot captured at HOME click
        return startAxesRefs.current[deviceId] ?? [0, 0, 0, 0];
    }, []);

    /* ── STATUS polling ────────────────────────────────────────────── */
    const startPolling = useCallback((deviceId) => {
        if (pollRefs.current[deviceId]) return;
        const id = setInterval(() => {
            onLog({ deviceId, type: 'send', msg: '→ STATUS' });
            setChairs(prev => {
                const chair = prev.find(c => c.deviceId === deviceId);
                if (!chair || !chair.connected) return prev;
                // While homing, poll still responds (descending values come from descent anim)
                if (chair.homing) {
                    onLog({ deviceId, type: 'recv', msg: `← POS:${chair.axes.map(v => v.toFixed(1)).join(',')}` });
                    return prev.map(c =>
                        c.deviceId === deviceId ? { ...c, lastPolled: new Date() } : c
                    );
                }
                // Normal mode: small random walk
                const newAxes = chair.axes.map(fluctuate);
                onLog({ deviceId, type: 'recv', msg: `← POS:${newAxes.map(v => v.toFixed(1)).join(',')}` });
                return prev.map(c =>
                    c.deviceId === deviceId ? { ...c, axes: newAxes, lastPolled: new Date() } : c
                );
            });
        }, POLL_INTERVAL_MS);
        pollRefs.current[deviceId] = id;
    }, [onLog]);

    const stopPolling = useCallback((deviceId) => {
        clearInterval(pollRefs.current[deviceId]);
        delete pollRefs.current[deviceId];
    }, []);

    /* ── Connect ───────────────────────────────────────────────────── */
    const connectChair = useCallback(async () => {
        setConnecting(true);
        _simCounter++;
        const deviceId = `sim-${_simCounter}-${Date.now()}`;
        const chairNum = String(_simCounter).padStart(2, '0');
        const devName = `ESP32-Chair-${chairNum}`;
        const initAxes = randomAxes();

        onLog({ deviceId, type: 'info', msg: `[SIM] Scanning for "${devName}"…` });
        await new Promise(r => setTimeout(r, 1200));   // fake connect delay

        onLog({ deviceId, type: 'info', msg: `[SIM] Connected ✓ — simulation active` });
        onLog({ deviceId, type: 'recv', msg: `← POS:${initAxes.map(v => v.toFixed(1)).join(',')}` });

        setChairs(prev => [
            ...prev,
            {
                deviceId,
                name: `Chair ${chairNum}`,
                deviceName: `${devName} [SIM]`,
                axes: initAxes,
                lastPolled: new Date(),
                homing: false,
                connected: true,
            },
        ]);

        setConnecting(false);
        startPolling(deviceId);
    }, [onLog, startPolling]);

    /* ── HOME with smooth descent animation ────────────────────────── */
    const homeChair = useCallback((deviceId) => {
        // Capture current axes at the moment HOME is pressed
        setChairs(prev => {
            const chair = prev.find(c => c.deviceId === deviceId);
            if (!chair) return prev;
            startAxesRefs.current[deviceId] = [...chair.axes];
            return prev.map(c =>
                c.deviceId === deviceId ? { ...c, homing: true } : c
            );
        });

        onLog({ deviceId, type: 'send', msg: '→ HOME [SIM] — will auto-disconnect when done' });

        // Clear any previous descent
        clearInterval(descentRefs.current[deviceId]);

        const startTime = Date.now();

        const animId = setInterval(() => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / DESCENT_DURATION_MS, 1);
            const eased = easeOutCubic(progress);
            const baseAxes = startAxesRefs.current[deviceId] ?? [100, 100, 100, 100];

            const newAxes = baseAxes.map(v =>
                progress >= 1 ? 0 : parseFloat(Math.max(0, v * (1 - eased)).toFixed(1))
            );

            setChairs(prev =>
                prev.map(c =>
                    c.deviceId === deviceId
                        ? { ...c, axes: newAxes, lastPolled: new Date(), homing: progress < 1 }
                        : c
                )
            );

            if (progress >= 1) {
                clearInterval(animId);
                delete descentRefs.current[deviceId];
                delete startAxesRefs.current[deviceId];
                onLog({ deviceId, type: 'recv', msg: '← POS:0.0,0.0,0.0,0.0 — floor reached ✓' });
                onLog({ deviceId, type: 'info', msg: '✓ Homing complete — disconnecting in 3 s…' });
                setTimeout(() => disconnectChair(deviceId), 3000);
            }
        }, DESCENT_TICK_MS);

        descentRefs.current[deviceId] = animId;
    }, [onLog]);

    /* ── Disconnect ─────────────────────────────────────────────────── */
    const disconnectChair = useCallback((deviceId) => {
        stopPolling(deviceId);
        clearInterval(descentRefs.current[deviceId]);
        delete descentRefs.current[deviceId];
        delete startAxesRefs.current[deviceId];
        onLog({ deviceId, type: 'warn', msg: '[SIM] Disconnected' });
        setChairs(prev => prev.filter(c => c.deviceId !== deviceId));
    }, [stopPolling, onLog]);

    return { chairs, connecting, connectChair, homeChair, disconnectChair };
}
