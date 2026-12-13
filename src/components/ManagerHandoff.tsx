import React, { useRef, useState } from 'react';
import type { HandoffState } from '../../shared/types.ts';
import { AnchoredDropdown } from './AnchoredDropdown.tsx';
import { Icon, ThinkingDial } from './Icons.tsx';

export function ManagerHandoffButton({
  handoff,
  onStart,
}: {
  handoff: HandoffState;
  onStart: () => void;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`icon-btn${open || handoff.active ? ' active' : ''}`}
        title="Manager handoff"
        aria-label="Manager handoff"
        onClick={() => setOpen((v) => !v)}
        style={{ marginBottom: 1 }}
      >
        <Icon name="handoff" size={15} />
      </button>

      <AnchoredDropdown
        open={open}
        anchorRef={btnRef}
        align="left"
        className="popover"
        onClose={() => setOpen(false)}
      >
        <div className="dropdown-head">
          <h2 className="dropdown-title">Manager Handoff</h2>
          <button type="button" className="icon-btn" onClick={() => setOpen(false)}>
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className="dropdown-body">
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.5 }}>
            Rotates the manager onto a fresh context window in 3 steps: records open state, spawns a
            replacement manager with the same model and open questions, and retires the prior session.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="ghost small" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="primary small"
              disabled={handoff.active}
              onClick={() => {
                setOpen(false);
                onStart();
              }}
            >
              Start handoff
            </button>
          </div>
        </div>
      </AnchoredDropdown>
    </>
  );
}

export function ManagerHandoffStrip({
  handoff,
  onDismiss,
}: {
  handoff: HandoffState;
  onDismiss: () => void;
}) {
  if (!handoff.active) return null;

  const steps = [
    { n: 1, label: 'Record brief' },
    { n: 2, label: 'Spawn & migrate' },
    { n: 3, label: 'Verify & retire' },
  ];

  return (
    <div className="handoff-strip" role="status">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div className="handoff-steps">
          {steps.map((s) => {
            const done = handoff.step > s.n;
            const active = handoff.step === s.n;
            return (
              <span
                key={s.n}
                className={`handoff-step${done ? ' done' : active ? ' active' : ''}`}
              >
                {done ? (
                  <Icon name="done" size={14} />
                ) : active ? (
                  <ThinkingDial size={14} />
                ) : (
                  <Icon name="idle" size={14} />
                )}
                <span>{s.label}</span>
              </span>
            );
          })}
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{handoff.detail}</div>
      </div>
      <button type="button" className="ghost small" onClick={onDismiss}>
        {handoff.step >= 4 ? 'Dismiss' : 'Hide'}
      </button>
    </div>
  );
}
