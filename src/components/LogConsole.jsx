import { useRef, useEffect } from 'react';
import { IconTerminal } from './Icons';

const TYPE_LABELS = {
    info: 'INFO ',
    send: 'SEND ',
    recv: 'RECV ',
    warn: 'WARN ',
    error: 'ERR  ',
};

function fmt(date) {
    return date.toLocaleTimeString('en-US', {
        hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
}

export function LogConsole({ entries, onClear }) {
    const bodyRef = useRef(null);

    // Auto-scroll to top (newest) when entries change
    useEffect(() => {
        if (bodyRef.current) bodyRef.current.scrollTop = 0;
    }, [entries.length]);

    return (
        <section className="log-panel" aria-label="BLE Activity Log">
            <div className="log-panel-header">
                <div className="log-title">
                    <IconTerminal size={13} color="var(--cyan)" />
                    BLE Activity Log
                    <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                        ({entries.length})
                    </span>
                </div>
                <button className="log-clear-btn" onClick={onClear} id="btn-clear-log">
                    Clear
                </button>
            </div>

            <div className="log-body" ref={bodyRef}>
                {entries.length === 0 ? (
                    <span style={{ color: 'var(--text-muted)' }}>
            // Waiting for BLE activity…
                    </span>
                ) : (
                    entries.map(e => (
                        <div key={e.id} className="log-entry">
                            <span className="log-time">{fmt(e.time)}</span>
                            <span className={`log-msg ${e.type}`}>
                                [{TYPE_LABELS[e.type] ?? e.type.toUpperCase()}]
                            </span>
                            <span className="log-device" title={e.deviceId}>
                                {e.deviceId === 'system' ? 'SYSTEM' : e.deviceId.slice(-8).toUpperCase()}
                            </span>
                            <span className={`log-msg ${e.type}`}>{e.msg}</span>
                        </div>
                    ))
                )}
            </div>
        </section>
    );
}
