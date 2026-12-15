import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { RunningProcess } from '../../shared/types.ts';
import { isWindowActive, subscribeWindowActivity } from '../windowActivity.ts';
import { Icon } from './icons.tsx';
import './running-processes.css';

const HOVER_OPEN_MS = 120;
const HOVER_LEAVE_MS = 70;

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

export interface RunningProcessesProps {
  processes: RunningProcess[];
  onOpenSession?: (sessionId: string) => void;
  open?: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  onClose?: () => void;
  className?: string;
}

export function RunningProcesses({
  processes,
  onOpenSession,
  open: controlledOpen,
  onClose,
  className,
}: RunningProcessesProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [nowMs, setNowMs] = useState(() => Date.now());

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);

  const isOpen = Boolean(controlledOpen) || internalOpen;

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, []);

  const closePopover = useCallback(() => {
    clearTimers();
    setPinned(false);
    setInternalOpen(false);
    onClose?.();
  }, [clearTimers, onClose]);

  useEffect(() => clearTimers, [clearTimers]);

  // Tick elapsed duration every 1,000ms ONLY while open AND window is active
  useEffect(() => {
    if (!isOpen) return;
    let intervalId: number | null = null;

    const start = () => {
      if (intervalId !== null) return;
      setNowMs(Date.now());
      intervalId = window.setInterval(() => {
        if (!isWindowActive()) return;
        setNowMs(Date.now());
      }, 1000);
    };

    const stop = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    if (isWindowActive()) start();
    const unsub = subscribeWindowActivity((active) => {
      if (active) start();
      else stop();
    });

    return () => {
      unsub();
      stop();
    };
  }, [isOpen]);

  // Close on Escape or outside click while open
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePopover();
        triggerRef.current?.focus();
      }
    };
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        closePopover();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [isOpen, closePopover]);

  if (processes.length === 0 && !controlledOpen) {
    return null;
  }

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePointerEnter = () => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (isOpen || openTimerRef.current !== null) return;
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      setInternalOpen(true);
    }, HOVER_OPEN_MS);
  };

  const handlePointerLeave = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (pinned) return;
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
    }
    leaveTimerRef.current = window.setTimeout(() => {
      leaveTimerRef.current = null;
      setInternalOpen(false);
      onClose?.();
    }, HOVER_LEAVE_MS);
  };

  const handleFocus = () => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setInternalOpen(true);
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    const nextTarget = e.relatedTarget as Node | null;
    if (nextTarget && wrapRef.current?.contains(nextTarget)) return;
    if (!pinned) {
      setInternalOpen(false);
      onClose?.();
    }
  };

  return (
    <div
      ref={wrapRef}
      className={className ? `proc-wrap ${className}` : 'proc-wrap'}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`proc-trigger${isOpen ? ' is-open' : ''}`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={() => {
          clearTimers();
          if (isOpen && pinned) {
            closePopover();
          } else {
            setPinned(true);
            setInternalOpen(true);
          }
        }}
      >
        <Icon name="working" size={14} />
        <span className="proc-trigger-label tabular">
          {processes.length} running {processes.length === 1 ? 'process' : 'processes'}
        </span>
        <Icon name="chevron" size={14} className="proc-trigger-chevron" />
      </button>

      {isOpen && (
        <div
          className="proc-popover"
          role="dialog"
          aria-label="Running processes"
        >
          <div className="proc-popover-head">
            <span className="proc-popover-title">Running processes</span>
            <span className="proc-popover-count tabular">{processes.length}</span>
          </div>
          <div className="proc-list">
            {processes.length === 0 ? (
              <div className="proc-empty">No active background processes.</div>
            ) : (
              processes.map((p) => {
                const rowOpen = expandedIds.has(p.id);
                return (
                  <div key={p.id} className="proc-row">
                    <div className="proc-row-head">
                      <button
                        type="button"
                        className={`proc-row-btn${rowOpen ? ' is-open' : ''}`}
                        aria-expanded={rowOpen}
                        onClick={() => toggleExpanded(p.id)}
                      >
                        <Icon name="chevron" size={14} className="proc-row-chevron" />
                        <span className="proc-row-cmd" title={p.command}>
                          {p.command}
                        </span>
                        <span className="proc-row-elapsed tabular">
                          {formatElapsed(p.startedAt, nowMs)}
                        </span>
                      </button>
                      {onOpenSession && (
                        <button
                          type="button"
                          className="proc-row-session"
                          title={`Open ${p.sessionName} (PID ${p.pid})`}
                          onClick={() => {
                            onOpenSession(p.sessionId);
                            closePopover();
                          }}
                        >
                          {p.sessionName}
                        </button>
                      )}
                    </div>
                    {rowOpen && (
                      <div className="proc-output-drawer">
                        <div className="proc-output-meta tabular">
                          <span>PID {p.pid}</span>
                          <span className="proc-output-cwd">{p.cwd}</span>
                        </div>
                        <pre className="proc-output">{p.output || 'No output yet.'}</pre>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
