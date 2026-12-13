import React from 'react';
import { SendOrbit, StopDial } from './Icons.tsx';

export function TurnButton({
  canStop,
  sending,
  disabled,
  turns,
  onSend,
  onStop,
}: {
  canStop: boolean;
  sending: boolean;
  disabled: boolean;
  turns: number;
  onSend: () => void;
  onStop: () => void;
}) {
  if (canStop) {
    return (
      <button
        type="button"
        className="turn-btn stop-btn"
        title="Interrupt active turn"
        aria-label="Interrupt active turn"
        onClick={onStop}
      >
        <StopDial />
      </button>
    );
  }
  return (
    <button
      type="button"
      className="turn-btn"
      title="Send message (Enter)"
      aria-label="Send message"
      disabled={disabled}
      onClick={onSend}
    >
      <SendOrbit turns={turns} sending={sending} />
    </button>
  );
}
