import React from 'react';
import { playSoftChime, type NotificationPrefs } from '../notifications.ts';
import { AnchoredDropdown } from './AnchoredDropdown.tsx';
import { Icon } from './Icons.tsx';
import './notifications.css';

export function NotificationBell({
  open,
  anchorRef,
  prefs,
  onChange,
  onClose,
}: {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  prefs: NotificationPrefs;
  onChange: (next: NotificationPrefs) => void;
  onClose: () => void;
}) {
  const toggle = (key: keyof NotificationPrefs) => {
    onChange({ ...prefs, [key]: !prefs[key] });
  };

  return (
    <AnchoredDropdown
      open={open}
      anchorRef={anchorRef}
      align="right"
      className="notif-dropdown"
      onClose={onClose}
    >
      <div className="dropdown-head">
        <h2 className="dropdown-title">Notifications</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close notifications">
          <Icon name="close" size={15} />
        </button>
      </div>
      <div className="dropdown-body" style={{ gap: 4 }}>
        <div className="notif-row">
          <label>
            <input
              type="checkbox"
              className="notif-toggle"
              checked={prefs.enabled}
              onChange={() => {
                if (!prefs.enabled && 'Notification' in window && Notification.permission === 'default') {
                  Notification.requestPermission().catch(() => {});
                }
                toggle('enabled');
              }}
            />
            <strong>Desktop notifications</strong>
          </label>
        </div>

        <div className="notif-row">
          <label>
            <input
              type="checkbox"
              className="notif-toggle"
              checked={prefs.sound}
              onChange={() => toggle('sound')}
            />
            <span>Subtle chime sound</span>
          </label>
          <button type="button" className="ghost small" onClick={() => playSoftChime()}>
            Test
          </button>
        </div>

        <div className="section-label" style={{ marginTop: 10, marginBottom: 4 }}>
          Notify when
        </div>

        {(
          [
            ['managerReply', 'Manager replies to you'],
            ['newQuestion', 'New question opened'],
            ['bulletinUpdate', 'Bulletin updated'],
            ['approvalPrompt', 'Shell approval prompt'],
            ['needsAttention', 'Worker needs attention'],
            ['unrecoveredError', 'Unrecovered session error'],
          ] as const
        ).map(([key, label]) => (
          <div key={key} className="notif-row">
            <label>
              <input
                type="checkbox"
                className="notif-toggle"
                checked={prefs[key]}
                onChange={() => toggle(key)}
              />
              <span>{label}</span>
            </label>
          </div>
        ))}
      </div>
    </AnchoredDropdown>
  );
}
