import { useMemo } from 'react';
import {
    IconChair, IconHome, IconDisconnect, IconArrowDown,
} from './Icons';

/** Maximum expected axis height in mm (used for progress bar scaling) */
const MAX_HEIGHT = 200;

const AXIS_LABELS = ['Axis A', 'Axis B', 'Axis C', 'Axis D'];

function AxisBar({ label, value }) {
    const elevated = value > 0.5;
    const zero = value === 0;
    const pct = Math.min((value / MAX_HEIGHT) * 100, 100);

    return (
        <div className={`axis-item ${elevated ? 'active' : ''}`}>
            <div className="axis-label-row">
                <span className="axis-label">{label}</span>
                <span className={`axis-value ${elevated ? 'elevated' : zero ? 'zero' : ''}`}>
                    {value.toFixed(1)}<span className="axis-unit"> mm</span>
                </span>
            </div>
            <div className="axis-bar-track">
                <div
                    className={`axis-bar-fill ${elevated ? 'elevated' : zero ? 'zero-fill' : ''}`}
                    style={{ width: `${Math.max(pct, value > 0 ? 3 : 0)}%` }}
                />
            </div>
        </div>
    );
}

function StatusBadge({ axes }) {
    if (!axes) {
        return (
            <span className="status-badge connecting">
                <span className="badge-dot" />
                Awaiting Data
            </span>
        );
    }
    const allZero = axes.every(v => v <= 0.01);
    const anySuspended = axes.some(v => v > 0.5);

    if (allZero) {
        return (
            <span className="status-badge ready" title="All axes at floor level">
                <span className="badge-dot" />
                Ready / Floor
            </span>
        );
    }
    if (anySuspended) {
        return (
            <span className="status-badge suspended" title="One or more axes elevated">
                <span className="badge-dot" />
                Suspended Mid-Air
            </span>
        );
    }
    return (
        <span className="status-badge connecting">
            <span className="badge-dot" />
            Intermediate
        </span>
    );
}

function formatTime(date) {
    if (!date) return null;
    return date.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function ChairCard({ chair, onHome, onDisconnect }) {
    const { deviceId, name, deviceName, axes, lastPolled, homing, connected } = chair;

    const isSuspended = useMemo(
        () => axes && axes.some(v => v > 0.5),
        [axes]
    );

    return (
        <article
            className={`chair-card ${isSuspended ? 'suspended' : ''}`}
            aria-label={`Chair card for ${name}`}
        >
            {/* Header */}
            <div className="card-header">
                <div className="card-chair-id">
                    <div className="chair-icon">
                        <IconChair size={22} color="var(--cyan)" />
                    </div>
                    <div>
                        <div className="chair-name">{name}</div>
                        <div className="chair-device-name">{deviceName}</div>
                    </div>
                </div>
                <StatusBadge axes={axes} />
            </div>

            <hr className="card-divider" />

            {/* Axis Readings */}
            <div className="card-axes">
                <div className="axes-label">Flash Memory — 4-Axis Heights</div>
                {axes ? (
                    <div className="axes-grid">
                        {axes.map((val, i) => (
                            <AxisBar key={AXIS_LABELS[i]} label={AXIS_LABELS[i]} value={val} />
                        ))}
                    </div>
                ) : (
                    <div className="axes-grid">
                        {AXIS_LABELS.map(lbl => (
                            <div className="axis-item" key={lbl}>
                                <div className="axis-label-row">
                                    <span className="axis-label">{lbl}</span>
                                    <span className="axis-value" style={{ color: 'var(--text-muted)' }}>—</span>
                                </div>
                                <div className="axis-bar-track">
                                    <div className="axis-bar-fill" style={{ width: '0%' }} />
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Last polled timestamp */}
            {lastPolled && (
                <div className="last-polled">
                    <span style={{ color: 'var(--cyan)', opacity: 0.5 }}>●</span>
                    Last polled {formatTime(lastPolled)}
                </div>
            )}

            {/* Footer actions */}
            <div className="card-footer">
                <button
                    id={`btn-home-${deviceId}`}
                    className={`btn-home ${homing ? 'homing' : ''}`}
                    onClick={() => onHome(deviceId)}
                    disabled={!connected || homing}
                    aria-label={`Trigger HOME sequence for ${name}`}
                    title="Send HOME command — chair will auto-descend to floor level"
                >
                    {homing ? (
                        <>
                            <IconArrowDown size={18} color="white" />
                            Homing…
                        </>
                    ) : (
                        <>
                            <IconHome size={18} color="white" />
                            HOME
                        </>
                    )}
                </button>

                <button
                    id={`btn-disconnect-${deviceId}`}
                    className="btn-disconnect"
                    onClick={() => onDisconnect(deviceId)}
                    aria-label={`Disconnect ${name}`}
                >
                    <IconDisconnect size={14} />
                    Disconnect
                </button>
            </div>
        </article>
    );
}
