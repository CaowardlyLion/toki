import React, { useEffect, useState } from 'react';
import { playSoftChime, type NotificationPrefs } from '../notifications.ts';
import { AnchoredDropdown } from './AnchoredDropdown.tsx';
import { Icon } from './icons.tsx';
import './notifications.css';

type PermissionState = NotificationPermission | 'unsupported';

function readPermission(): PermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export interface NotificationBellProps {
  open: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  inline?: boolean;
  prefs: NotificationPrefs;
  onChange: (next: NotificationPrefs) => void;
  onClose: () => void;
}

export function NotificationBell({
  open,
  anchorRef,
  inline = false,
  prefs,
  onChange,
  onClose,
}: NotificationBellProps) {
  const [permission, setPermission] = useState<PermissionState>(readPermission);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (open) {
      setPermission(readPermission());
    }
  }, [open]);

  const togglePref = (key: Exclude<keyof NotificationPrefs, 'enabled'>) => {
    onChange({ ...prefs, [key]: !prefs[key] });
  };

  const handleToggleEnabled = async () => {
    if (prefs.enabled) {
      onChange({ ...prefs, enabled: false });
      return;
    }

    const current = readPermission();
    setPermission(current);
    if (current === 'unsupported' || current === 'denied') {
      return;
    }

    if (current === 'granted') {
      onChange({ ...prefs, enabled: true });
      return;
    }

    setRequesting(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        onChange({ ...prefs, enabled: true });
      }
    } catch {
      setPermission(readPermission());
    } finally {
      setRequesting(false);
    }
  };

  const enabledChecked = prefs.enabled && permission === 'granted';

  return (
    <AnchoredDropdown
      open={open}
      anchorRef={anchorRef}
      inline={inline}
      align="right"
      ariaLabel="Notifications"
      className="notify-menu"
      onClose={onClose}
    >
      <div className="notify-head">
        <h2 className="notify-title">Notifications</h2>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="Close notifications"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      <div className="notify-body">
        <label className="check">
          <input
            type="checkbox"
            checked={enabledChecked}
            disabled={requesting || permission === 'unsupported' || permission === 'denied'}
            onChange={() => void handleToggleEnabled()}
          />
          <span className="check-copy">
            <strong>Desktop notifications</strong>
            <span className="check-sub">Only fires when Toki is unfocused or hidden.</span>
          </span>
        </label>

        {permission === 'unsupported' && (
          <div className="notify-status" role="status">
            Desktop notifications are not supported in this browser.
          </div>
        )}

        {permission === 'denied' && (
          <div className="notify-status denied" role="status">
            Notification permission is blocked in your browser settings. Allow notifications for
            this site to enable alerts.
          </div>
        )}

        <div className="notify-sound-row">
          <label className="check">
            <input
              type="checkbox"
              checked={prefs.sound}
              onChange={() => togglePref('sound')}
            />
            <span>Subtle chime sound</span>
          </label>
          <button type="button" className="ghost small" onClick={() => playSoftChime()}>
            Test
          </button>
        </div>

        <div className="section-label notify-section">Notify when</div>

        {(
          [
            ['managerReply', 'Manager replies to you'],
            ['newQuestion', 'New question opened'],
            ['bulletinUpdate', 'Bulletin created or updated'],
            ['approvalPrompt', 'Shell approval prompt'],
            ['needsAttention', 'Worker needs attention'],
            ['unrecoveredError', 'Unrecovered session error'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="check">
            <input
              type="checkbox"
              checked={prefs[key]}
              onChange={() => togglePref(key)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </AnchoredDropdown>
  );
}
