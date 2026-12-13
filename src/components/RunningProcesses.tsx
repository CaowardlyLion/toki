import React, { useEffect, useState } from 'react';
import type { RunningProcess } from '../../shared/types.ts';
import { AnchoredDropdown } from './AnchoredDropdown.tsx';
import { Icon } from './Icons.tsx';
import './running-processes.css';

function formatElapsed(iso: string, nowMs: number): string {
  const sec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m`;
  }
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function RunningProcesses({
  open,
  anchorRef,
  processes,
  onOpenSession,
  onClose,
}: {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  processes: RunningProcess[];
  onOpenSession: (sessionId: string) => void;
  onClose: () => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  return (
    <AnchoredDropdown
      open={open}
      anchorRef={anchorRef}
      align="left"
      className="procs-dropdown"
      onClose={onClose}
    >
      <div className="dropdown-head">
        <h2 className="dropdown-title">Running Processes</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close running processes">
          <Icon name="close" size={15} />
        </button>
      </div>
      <div className="dropdown-body">
        {processes.length === 0 ? (
          <div className="dropdown-empty">No active background processes</div>
        ) : (
          processes.map((p) => (
            <div key={p.id} className="proc-item">
              <div className="proc-item-top">
                <button
                  type="button"
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    fontWeight: 600,
                    fontSize: 13.5,
                    color: 'var(--accent-text)',
                    cursor: 'pointer',
                  }}
                  onClick={() => {
                    onOpenSession(p.sessionId);
                    onClose();
                  }}
                >
                  {p.sessionName}
                </button>
                <span className="tabular" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                  PID {p.pid} · {formatElapsed(p.startedAt, nowMs)}
                </span>
              </div>
              <div className="proc-cmd">{p.command}</div>
              <div className="proc-meta">
                <span style={{ fontFamily: 'var(--mono)' }}>{p.cwd}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </AnchoredDropdown>
  );
}
