import { useRef, useState } from 'react';
import type { AgentView, HandoffState } from '../../shared/types.ts';
import { AnchoredDropdown } from './AnchoredDropdown.tsx';
import { Icon, ThinkingDial } from './icons.tsx';

export function ManagerHandoffButton({
  manager,
  handoff,
  onStart,
}: {
  manager?: AgentView | null;
  handoff: HandoffState;
  onStart: () => void;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const noManager = !manager;
  const managerWorking = manager?.state === 'working';
  const startBlocked = noManager || handoff.active || Boolean(managerWorking);

  const blockedNote = noManager
    ? 'No active manager session is available.'
    : handoff.active
      ? 'A manager handoff is already in progress.'
      : managerWorking
        ? 'Wait for the manager to finish its current turn before starting a handoff.'
        : null;

  return (
    <div className="anchored-wrap">
      <button
        ref={btnRef}
        type="button"
        className={`subbar-action subbar-handoff${open || handoff.active ? ' active' : ''}`}
        title="Manager handoff"
        aria-label="Manager handoff"
        onClick={() => setOpen((v) => !v)}
      >
        <span>Hand off</span>
      </button>

      <AnchoredDropdown
        open={open}
        anchorRef={btnRef}
        inline
        align="left"
        ariaLabel="Manager handoff"
        className="popover handoff-popover"
        onClose={() => setOpen(false)}
      >
        <div className="dropdown-head">
          <h2 className="dropdown-title">Manager Handoff</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close handoff menu"
            onClick={() => setOpen(false)}
          >
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className="dropdown-body">
          <p className="handoff-copy">
            Rotates the manager onto a fresh context window in 3 steps: records open state, spawns a
            replacement manager with the same model and open questions, and retires the prior
            session.
          </p>
          {blockedNote && <p className="handoff-blocked">{blockedNote}</p>}
          <div className="handoff-actions">
            <button type="button" className="ghost small" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="primary small"
              disabled={startBlocked}
              onClick={() => {
                if (startBlocked) return;
                setOpen(false);
                onStart();
              }}
            >
              Start handoff
            </button>
          </div>
        </div>
      </AnchoredDropdown>
    </div>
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
    <div className="handoff-status" role="status">
      <div className="handoff-status-main">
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
        {handoff.detail && <span className="handoff-detail">{handoff.detail}</span>}
        {handoff.error && (
          <span className="handoff-error" role="alert">
            {handoff.error}
          </span>
        )}
      </div>
      <button type="button" className="ghost small" onClick={onDismiss}>
        {handoff.step >= 4 ? 'Dismiss' : 'Hide'}
      </button>
    </div>
  );
}
