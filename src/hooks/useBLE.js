/**
 * useBLE  –  Web Bluetooth hook for ESP32 BLE chair control
 *
 * Firmware uses a SINGLE characteristic for both WRITE and NOTIFY:
 *   Service UUID : 6E400001-B5A3-F393-E0A9-E50E24DCCA9E
 *   Char UUID    : 6E400002-B5A3-F393-E0A9-E50E24DCCA9E  (WRITE + NOTIFY)
 *
 * Commands sent   → STATUS, HOME, START, STOP, LOAD:N
 * Response format ← POS:A.A,B.B,C.C,D.D  (mm, 1 decimal)
 */

import { useState, useRef, useCallback } from 'react';

const SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const CHAR_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'; // WRITE + NOTIFY
const POLL_INTERVAL_MS = 3000;

/** Parse  "POS:104.5,103.2,60.0,60.0" → [104.5, 103.2, 60.0, 60.0] */
function parsePos(raw) {
  try {
    const trimmed = raw.trim();
    if (!trimmed.startsWith('POS:')) return null;
    const parts = trimmed.slice(4).split(',').map(Number);
    if (parts.length !== 4 || parts.some(isNaN)) return null;
    return parts;
  } catch {
    return null;
  }
}

export function useBLE(onLog) {
  const [chairs, setChairs] = useState([]);
  const [connecting, setConnecting] = useState(false);
  const pollRefs = useRef({});  // deviceId → intervalId
  const charRefs = useRef({});  // deviceId → BLECharacteristic
  const deviceRefs = useRef({});  // deviceId → BluetoothDevice
  const homingRefs = useRef({});  // deviceId → boolean (currently homing)
  const disconnectRef = useRef(null); // forward-ref to disconnectChair

  /** Helper: patch one chair's state by deviceId */
  const updateChair = useCallback((deviceId, patch) => {
    setChairs(prev =>
      prev.map(c => c.deviceId === deviceId ? { ...c, ...patch } : c)
    );
  }, []);

  /** Write a UTF-8 string to the characteristic */
  const sendCommand = useCallback(async (deviceId, command) => {
    const char = charRefs.current[deviceId];
    if (!char) return;
    try {
      const encoded = new TextEncoder().encode(command);
      await char.writeValueWithResponse(encoded);
      onLog({ deviceId, type: 'send', msg: `→ ${command}` });
    } catch (err) {
      onLog({ deviceId, type: 'error', msg: `Write failed: ${err.message}` });
    }
  }, [onLog]);

  /** Handle incoming BLE notification */
  const buildNotificationHandler = useCallback((deviceId) => (event) => {
    const raw = new TextDecoder().decode(event.target.value);
    const trimmed = raw.trim();
    onLog({ deviceId, type: 'recv', msg: `← ${trimmed}` });

    // ── Auto-disconnect after homing completes ───────────────────
    if (trimmed === 'DONE' && homingRefs.current[deviceId]) {
      homingRefs.current[deviceId] = false;
      updateChair(deviceId, { homing: false });
      onLog({ deviceId, type: 'info', msg: '✓ Homing complete — disconnecting in 3 s…' });
      setTimeout(() => {
        disconnectRef.current?.(deviceId);
      }, 3000);
      return;
    }

    // Warn if the format is unexpected (helps debugging)
    if (trimmed && !trimmed.startsWith('POS:') && !trimmed.startsWith('DONE') &&
      !trimmed.startsWith('RUNNING') && !trimmed.startsWith('STOPPED') &&
      !trimmed.startsWith('ACK:') && !trimmed.startsWith('ERR:')) {
      onLog({ deviceId, type: 'warn', msg: `⚠ Unknown message: "${trimmed}"` });
    }

    const axes = parsePos(raw);
    if (axes) {
      updateChair(deviceId, { axes, lastPolled: new Date() });
    }
  }, [onLog, updateChair, homingRefs, disconnectRef]);

  /** Start STATUS polling every POLL_INTERVAL_MS */
  const startPolling = useCallback((deviceId) => {
    if (pollRefs.current[deviceId]) return;
    const id = setInterval(() => {
      sendCommand(deviceId, 'STATUS');
    }, POLL_INTERVAL_MS);
    pollRefs.current[deviceId] = id;
  }, [sendCommand]);

  /** Stop STATUS polling */
  const stopPolling = useCallback((deviceId) => {
    clearInterval(pollRefs.current[deviceId]);
    delete pollRefs.current[deviceId];
  }, []);

  /** Connect to a new BLE chair */
  const connectChair = useCallback(async () => {
    if (!navigator.bluetooth) {
      alert('Web Bluetooth is not supported.\nPlease use Chrome or Edge on desktop.');
      return;
    }
    setConnecting(true);

    // ── 1. Scan ─────────────────────────────────────────────────────
    let device;
    try {
      device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [SERVICE_UUID],
      });
    } catch (scanErr) {
      if (scanErr.name !== 'NotFoundError') {
        onLog({ deviceId: 'system', type: 'error', msg: `Scan error: ${scanErr.message}` });
      }
      setConnecting(false);
      return;
    }

    // ── 2. GATT connect & get characteristic ─────────────────────────
    try {
      onLog({ deviceId: device.id, type: 'info', msg: `Connecting to "${device.name}"…` });

      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(SERVICE_UUID);
      const char = await service.getCharacteristic(CHAR_UUID);

      charRefs.current[device.id] = char;
      deviceRefs.current[device.id] = device;

      // ── 3. Subscribe to notifications (ESP writes back on same char) ─
      const handler = buildNotificationHandler(device.id);
      char._notifyHandler = handler;
      await char.startNotifications();
      char.addEventListener('characteristicvaluechanged', handler);

      onLog({ deviceId: device.id, type: 'info', msg: 'Connected ✓ — subscribed to notifications on 6E400002' });

      // ── 4. Register chair in React state ────────────────────────────
      const chairIndex = Object.keys(deviceRefs.current).length;
      setChairs(prev => [
        ...prev,
        {
          deviceId: device.id,
          name: `Chair ${String(chairIndex).padStart(2, '0')}`,
          deviceName: device.name || 'Unknown Device',
          axes: null,
          lastPolled: null,
          homing: false,
          connected: true,
        },
      ]);

      // ── 5. Watch for unexpected disconnect ──────────────────────────
      device.addEventListener('gattserverdisconnected', () => {
        onLog({ deviceId: device.id, type: 'warn', msg: `"${device.name}" disconnected unexpectedly` });
        stopPolling(device.id);
        updateChair(device.id, { connected: false });
      });

      // ── 6. Request first STATUS after 600 ms, then start polling ────
      setTimeout(() => {
        sendCommand(device.id, 'STATUS');
        startPolling(device.id);
      }, 600);

    } catch (gattErr) {
      const msg = gattErr.message?.toLowerCase() ?? '';
      const isWrongDevice =
        msg.includes('not found') ||
        msg.includes('service not found') ||
        msg.includes('no services matching') ||
        msg.includes('gatt operation failed') ||
        gattErr.name === 'NotSupportedError';

      if (isWrongDevice) {
        onLog({
          deviceId: device?.id ?? 'system',
          type: 'error',
          msg: `"${device?.name || 'Device'}" doesn't have the chair BLE service. Make sure you select "Hometest - AstroPod" from the list.`,
        });
      } else {
        onLog({ deviceId: device?.id ?? 'system', type: 'error', msg: `GATT error: ${gattErr.message}` });
      }
    } finally {
      setConnecting(false);
    }
  }, [buildNotificationHandler, onLog, sendCommand, startPolling, stopPolling, updateChair]);

  /** Send HOME command — ESP auto-descends all axes to 0, then auto-disconnects */
  const homeChair = useCallback(async (deviceId) => {
    homingRefs.current[deviceId] = true;   // mark as homing for DONE handler
    updateChair(deviceId, { homing: true });
    onLog({ deviceId, type: 'send', msg: '→ HOME — will auto-disconnect when done' });
    await sendCommand(deviceId, 'HOME');
    // Safety fallback: if ESP never sends DONE (e.g. comms drop),
    // clear the homing flag after 60 s so the UI doesn't stay stuck.
    setTimeout(() => {
      if (homingRefs.current[deviceId]) {
        homingRefs.current[deviceId] = false;
        updateChair(deviceId, { homing: false });
      }
    }, 60000);
  }, [updateChair, sendCommand, onLog, homingRefs]);

  /** Gracefully disconnect a chair */
  const disconnectChair = useCallback(async (deviceId) => {
    stopPolling(deviceId);
    homingRefs.current[deviceId] = false;   // clear homing flag on disconnect
    const char = charRefs.current[deviceId];
    if (char && char._notifyHandler) {
      try {
        await char.stopNotifications();
        char.removeEventListener('characteristicvaluechanged', char._notifyHandler);
      } catch (_) { }
    }
    const device = deviceRefs.current[deviceId];
    if (device?.gatt?.connected) {
      try { device.gatt.disconnect(); } catch (_) { }
    }
    delete charRefs.current[deviceId];
    delete deviceRefs.current[deviceId];
    const wasAutoDisconnect = !homingRefs.current[deviceId]; // already cleared above
    onLog({ deviceId, type: 'warn', msg: 'Disconnected' });
    setChairs(prev => prev.filter(c => c.deviceId !== deviceId));
  }, [stopPolling, onLog, homingRefs]);

  // Keep disconnectRef in sync so the notification handler can call it
  disconnectRef.current = disconnectChair;

  return {
    chairs,
    connecting,
    connectChair,
    homeChair,
    disconnectChair,
  };
}
