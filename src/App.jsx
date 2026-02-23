import { useState } from 'react';
import { useBLE } from './hooks/useBLE';
import { useSimBLE } from './hooks/useSimBLE';
import { useLog } from './hooks/useLog';
import { ChairCard } from './components/ChairCard';
import { LogConsole } from './components/LogConsole';
import {
  IconBluetooth, IconPlus, IconSignal,
} from './components/Icons';

/* ── Simulation toggle icon ─────────────────────────────────────── */
function IconFlask({ size = 16, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 3h6M9 3v8L4.5 19A1 1 0 005.4 21h13.2a1 1 0 00.9-1.47L15 11V3" />
      <line x1="6" y1="16" x2="18" y2="16" />
    </svg>
  );
}

/* ── Sim Mode Toggle ─────────────────────────────────────────────── */
function SimToggle({ enabled, onChange }) {
  return (
    <button
      id="btn-sim-toggle"
      className={`sim-toggle ${enabled ? 'sim-on' : ''}`}
      onClick={() => onChange(!enabled)}
      aria-pressed={enabled}
      title={enabled ? 'Simulation Mode ON — click to switch to real hardware' : 'Enable Simulation Mode (no hardware needed)'}
    >
      <span className="sim-toggle-icon">
        <IconFlask size={14} color={enabled ? '#f5c518' : 'var(--text-muted)'} />
      </span>
      <span className="sim-toggle-label">SIM</span>
      <span className={`sim-toggle-pill ${enabled ? 'on' : ''}`}>
        <span className="sim-toggle-thumb" />
      </span>
    </button>
  );
}

/* ── Empty State ─────────────────────────────────────────────────── */
function EmptyState({ onConnect, connecting, simMode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <IconBluetooth size={40} color="var(--cyan)" />
      </div>
      <div>
        <h2 className="empty-title">No Chairs Connected</h2>
        <p className="empty-desc">
          {simMode
            ? (<><strong style={{ color: 'var(--yellow)' }}>Simulation Mode is ON.</strong> Click below to add a virtual chair that responds with mock sensor data — no hardware required.</>)
            : (<>Click <strong>Connect New Chair</strong> to scan for ESP32 BLE motion chairs. Make sure Bluetooth is enabled and the firmware is running on the device.</>)
          }
        </p>
      </div>
      <button
        id="btn-connect-empty"
        className="btn-connect"
        onClick={onConnect}
        disabled={connecting}
        style={{ padding: '0.75rem 2rem', fontSize: '0.9rem' }}
      >
        <IconPlus size={16} />
        {connecting
          ? (simMode ? 'Simulating…' : 'Scanning…')
          : (simMode ? 'Add Simulated Chair' : 'Connect New Chair')
        }
      </button>

      {/* Protocol quick-ref */}
      <div style={{
        marginTop: '1.5rem',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-md)',
        padding: '1rem 1.5rem',
        maxWidth: 400,
        textAlign: 'left',
      }}>
        <div style={{
          fontSize: '0.65rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)',
          marginBottom: '0.6rem', letterSpacing: '0.08em', textTransform: 'uppercase',
        }}>
          {simMode ? 'Simulation Behaviour' : 'Protocol Reference'}
        </div>
        {(simMode ? [
          ['Connect', '1.2 s fake delay → chair appears'],
          ['STATUS poll', 'Every 3 s, random ±0.4 mm walk'],
          ['HOME command', 'Ease-out descent to 0.0 over 5 s'],
          ['Axes range', '80 – 120 mm on first connect'],
        ] : [
          ['Service UUID', '6E400001-…DCCA9E'],
          ['Char UUID', '6E400002-…DCCA9E'],
          ['Poll Interval', '3 000 ms  →  STATUS'],
          ['Status Reply', 'POS:A,B,C,D  (mm)'],
          ['Home Command', 'HOME'],
        ]).map(([k, v]) => (
          <div key={k} style={{ display: 'flex', gap: '1rem', marginBottom: '0.25rem' }}>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', flexShrink: 0, width: 110 }}>{k}</span>
            <span style={{ fontSize: '0.7rem', color: simMode ? 'var(--yellow)' : 'var(--cyan)', fontFamily: 'var(--font-mono)' }}>{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── App ─────────────────────────────────────────────────────────── */
export default function App() {
  const [simMode, setSimMode] = useState(false);

  const { entries, addLog, clearLog } = useLog();

  // Both hooks are ALWAYS called (React rules). We pick which output to use.
  const realBLE = useBLE(addLog);
  const simBLE = useSimBLE(addLog);

  const { chairs, connecting, connectChair, homeChair, disconnectChair } =
    simMode ? simBLE : realBLE;

  const hasChairs = chairs.length > 0;

  /* When toggling while chairs are connected, warn user */
  const handleToggleSim = (next) => {
    if (chairs.length > 0) {
      const label = simMode ? 'real hardware' : 'Simulation Mode';
      if (!window.confirm(`Switching to ${label} will keep existing ${simMode ? 'simulated' : 'real'} chairs visible but new connections will use ${label}. Continue?`)) return;
    }
    setSimMode(next);
  };

  return (
    <div className="app">
      {/* ── Header ────────────────────────────────────────────────── */}
      <header className="header" role="banner">
        <div className="header-brand">
          <div className="header-icon">
            <IconBluetooth size={20} color="#0a0c10" />
          </div>
          <div>
            <div className="header-title">VR Chair BLE Dashboard</div>
            <div className="header-subtitle">ESP32 Motion Control Master</div>
          </div>
        </div>

        <div className="header-right">
          {/* Live connection count */}
          {hasChairs && (
            <div className="ble-status-indicator">
              <span className={`ble-status-dot ${hasChairs ? 'active' : ''}`} />
              <IconSignal size={14} color="var(--green)" />
              {chairs.length} chair{chairs.length !== 1 ? 's' : ''} live
            </div>
          )}

          {/* Simulation toggle */}
          <SimToggle enabled={simMode} onChange={handleToggleSim} />

          <button
            id="btn-connect-header"
            className="btn-connect"
            onClick={connectChair}
            disabled={connecting}
            aria-label={simMode ? 'Add simulated chair' : 'Connect a new BLE chair'}
            style={simMode ? { background: 'linear-gradient(135deg, var(--yellow) 0%, #e07e00 100%)', boxShadow: '0 4px 15px rgba(245,197,24,0.3)' } : {}}
          >
            <IconPlus size={16} />
            {connecting
              ? (simMode ? 'Simulating…' : 'Scanning…')
              : (simMode ? 'Add Simulated Chair' : 'Connect New Chair')
            }
          </button>
        </div>
      </header>

      {/* Simulation mode banner */}
      {simMode && (
        <div className="sim-banner" role="status" aria-live="polite">
          <IconFlask size={14} color="var(--yellow)" />
          <strong>Simulation Mode Active</strong>
          — Web Bluetooth is bypassed. Chairs respond with synthetic data.
          Toggle <strong>SIM</strong> in the header to switch to real hardware.
        </div>
      )}

      {/* ── Main ──────────────────────────────────────────────────── */}
      <main className="main-content" role="main">
        {!hasChairs ? (
          <EmptyState onConnect={connectChair} connecting={connecting} simMode={simMode} />
        ) : (
          <>
            {/* Summary bar */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              marginBottom: '1.5rem', paddingBottom: '1rem',
              borderBottom: '1px solid var(--border-subtle)',
            }}>
              <div>
                <h1 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  Connected Chairs
                  {simMode && (
                    <span style={{
                      marginLeft: '0.75rem', fontSize: '0.65rem', fontFamily: 'var(--font-mono)',
                      background: 'var(--yellow-dim)', border: '1px solid rgba(245,197,24,0.35)',
                      color: 'var(--yellow)', padding: '0.15rem 0.5rem', borderRadius: '4px',
                      verticalAlign: 'middle', letterSpacing: '0.06em',
                    }}>
                      SIM
                    </span>
                  )}
                </h1>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem', fontFamily: 'var(--font-mono)' }}>
                  {chairs.length} device{chairs.length !== 1 ? 's' : ''} — polling every 3 s
                  {simMode ? ' (simulated)' : ''}
                </p>
              </div>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <span style={{ fontSize: '0.7rem', color: 'var(--green)', fontFamily: 'var(--font-mono)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--green)', display: 'inline-block' }} />
                  Ready: {chairs.filter(c => c.axes && c.axes.every(v => v <= 0.01)).length}
                </span>
                <span style={{ fontSize: '0.7rem', color: 'var(--yellow)', fontFamily: 'var(--font-mono)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--yellow)', display: 'inline-block' }} />
                  Suspended: {chairs.filter(c => c.axes && c.axes.some(v => v > 0.5)).length}
                </span>
              </div>
            </div>

            {/* Chair cards grid */}
            <div className="chairs-grid">
              {chairs.map(chair => (
                <ChairCard
                  key={chair.deviceId}
                  chair={chair}
                  onHome={homeChair}
                  onDisconnect={disconnectChair}
                />
              ))}
            </div>

            {/* Activity log */}
            <LogConsole entries={entries} onClear={clearLog} />
          </>
        )}

        {/* Show log even on empty state if there are entries */}
        {!hasChairs && entries.length > 0 && (
          <LogConsole entries={entries} onClear={clearLog} />
        )}
      </main>
    </div>
  );
}
