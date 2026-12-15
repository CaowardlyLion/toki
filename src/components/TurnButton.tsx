import { useEffect, useRef, useState } from 'react';
import { SendOrbit, StopDial } from './icons.tsx';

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
  onStop: () => void | Promise<void>;
}) {
  const [stopping, setStopping] = useState(false);
  const [stopError, setStopError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!canStop) {
      setStopping(false);
      setStopError(null);
    }
  }, [canStop]);

  if (canStop) {
    const handleStop = async () => {
      if (stopping) return;
      setStopping(true);
      setStopError(null);
      try {
        await onStop();
      } catch (err) {
        if (mountedRef.current) {
          setStopError(err instanceof Error ? err.message : 'Failed to interrupt turn');
        }
      } finally {
        if (mountedRef.current) {
          setStopping(false);
        }
      }
    };

    return (
      <div className="turn-btn-wrap">
        {stopError && (
          <span className="turn-btn-error" role="alert">
            {stopError}
          </span>
        )}
        <button
          type="button"
          className="turn-btn stop-btn"
          title="Interrupt active turn"
          aria-label="Interrupt active turn"
          aria-busy={stopping}
          disabled={stopping}
          onClick={handleStop}
        >
          <StopDial />
        </button>
      </div>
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
