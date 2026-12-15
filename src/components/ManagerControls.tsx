import type React from 'react';
import type { ConsoleSettings } from '../../shared/types.ts';
import { AnchoredDropdown } from './AnchoredDropdown.tsx';
import { Icon } from './icons.tsx';
import { ModelSelect } from './ModelSelect.tsx';

export interface ManagerControlsProps {
  open: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  inline?: boolean;
  settings: ConsoleSettings;
  availableModels?: string[];
  onUpdate: (patch: Partial<ConsoleSettings>) => void;
  onClose: () => void;
}

export function ManagerControls({
  open,
  anchorRef,
  inline = false,
  settings,
  availableModels,
  onUpdate,
  onClose,
}: ManagerControlsProps) {
  return (
    <AnchoredDropdown
      open={open}
      anchorRef={anchorRef}
      inline={inline}
      align="left"
      ariaLabel="Manager controls"
      className="popover"
      onClose={onClose}
    >
      <div className="dropdown-head">
        <h2 className="dropdown-title">Manager Settings</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings">
          <Icon name="close" size={14} />
        </button>
      </div>

      <div className="dropdown-body">
        <div className="mc-field">
          <label className="section-label" htmlFor="mc-manager-model">
            Manager model
          </label>
          <ModelSelect
            id="mc-manager-model"
            value={settings.managerModel}
            models={availableModels}
            ariaLabel="Manager model"
            onChange={(managerModel) => onUpdate({ managerModel })}
          />
        </div>

        <div className="mc-row">
          <div>
            <div className="mc-label">Per-worker wake cap</div>
            <div className="mc-help">Max automatic [Console] wakes per worker (1–100)</div>
          </div>
          <input
            type="number"
            min={1}
            max={100}
            className="field-input tabular mc-number"
            aria-label="Per-worker wake cap"
            value={settings.wakeCap}
            onChange={(e) => {
              const v = Math.max(1, Math.min(100, Number(e.target.value) || 8));
              onUpdate({ wakeCap: v });
            }}
          />
        </div>

        <label className="mc-check">
          <input
            type="checkbox"
            checked={settings.autoContinue}
            onChange={(e) => onUpdate({ autoContinue: e.target.checked })}
          />
          <div>
            <div className="mc-label">Auto-continue after Toshi restart</div>
            <div className="mc-help">
              Automatically resume turns interrupted within the last 12 hours
            </div>
          </div>
        </label>

        <label className="mc-check">
          <input
            type="checkbox"
            checked={settings.prReviews}
            onChange={(e) => onUpdate({ prReviews: e.target.checked })}
          />
          <div>
            <div className="mc-label">Astra PR reviews</div>
            <div className="mc-help">
              Allow manager to dispatch up to 5 rounds (8 concurrent slots)
            </div>
          </div>
        </label>

        <div className="mc-preview-note">
          Running in <strong>disconnected frontend preview</strong> — Toshi MCP &amp; Pi JSONL
          polling are mocked locally.
        </div>
      </div>
    </AnchoredDropdown>
  );
}
