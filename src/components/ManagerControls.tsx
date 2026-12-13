import React from 'react';
import type { ConsoleSettings } from '../../shared/types.ts';
import { AnchoredDropdown } from './AnchoredDropdown.tsx';
import { Icon } from './Icons.tsx';
import { ModelSelect } from './ModelSelect.tsx';

export function ManagerControls({
  open,
  anchorRef,
  settings,
  onUpdate,
  onClose,
}: {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  settings: ConsoleSettings;
  onUpdate: (patch: Partial<ConsoleSettings>) => void;
  onClose: () => void;
}) {
  return (
    <AnchoredDropdown
      open={open}
      anchorRef={anchorRef}
      align="left"
      className="popover"
      onClose={onClose}
    >
      <div className="dropdown-head">
        <h2 className="dropdown-title">Manager Settings</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
          <Icon name="close" size={15} />
        </button>
      </div>

      <div className="dropdown-body">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label className="section-label">Manager model</label>
          <ModelSelect
            value={settings.managerModel}
            onChange={(managerModel) => onUpdate({ managerModel })}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>Per-worker wake cap</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              Max automatic [Console] wakes per worker (1–100)
            </div>
          </div>
          <input
            type="number"
            min={1}
            max={100}
            className="field-input tabular"
            style={{ width: 72, textAlign: 'right' }}
            value={settings.wakeCap}
            onChange={(e) => {
              const v = Math.max(1, Math.min(100, Number(e.target.value) || 8));
              onUpdate({ wakeCap: v });
            }}
          />
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
            cursor: 'pointer',
            paddingTop: 6,
            borderTop: '1px solid var(--line)',
          }}
        >
          <input
            type="checkbox"
            checked={settings.autoContinue}
            onChange={(e) => onUpdate({ autoContinue: e.target.checked })}
            style={{ accentColor: 'var(--accent)', marginTop: 3 }}
          />
          <div>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>Auto-continue after Toshi restart</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              Automatically resume turns interrupted within the last 12 hours
            </div>
          </div>
        </label>

        <label
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
            cursor: 'pointer',
            paddingTop: 6,
            borderTop: '1px solid var(--line)',
          }}
        >
          <input
            type="checkbox"
            checked={settings.prReviews}
            onChange={(e) => onUpdate({ prReviews: e.target.checked })}
            style={{ accentColor: 'var(--accent)', marginTop: 3 }}
          />
          <div>
            <div style={{ fontWeight: 600, fontSize: 13.5 }}>Astra PR reviews</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              Allow manager to dispatch up to 5 rounds (8 concurrent slots)
            </div>
          </div>
        </label>

        <div
          style={{
            padding: '8px 10px',
            borderRadius: 8,
            background: 'var(--side)',
            border: '1px solid var(--line)',
            fontSize: 11.5,
            color: 'var(--muted)',
          }}
        >
          Running in <strong>disconnected frontend preview</strong> — Toshi MCP &amp; Pi JSONL polling are mocked locally.
        </div>
      </div>
    </AnchoredDropdown>
  );
}
