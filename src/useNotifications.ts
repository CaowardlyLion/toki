import { useEffect, useRef } from 'react';
import type { ConsoleState } from '../shared/types.ts';
import {
  captureNotificationState,
  detectNotificationEvents,
  playSoftChime,
  type NotificationEvent,
  type NotificationPrefs,
  type NotificationTarget,
  type NotificationTrackerState,
} from './notifications.ts';

const QUIET_WINDOW_MS = 3_000;
const MAX_BATCH_DELAY_MS = 10_000;
const BASE_TITLE = 'Toki';

export function viewing(doc: Document = document): boolean {
  return doc.visibilityState === 'visible' && doc.hasFocus();
}

export function useNotifications(
  state: ConsoleState,
  prefs: NotificationPrefs,
  onNavigate?: (target: NotificationTarget) => void,
): void {
  const prevRef = useRef<NotificationTrackerState | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;

  const queueRef = useRef<NotificationEvent[]>([]);
  const quietTimerRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const unreadRef = useRef(0);

  const clearTimers = () => {
    if (quietTimerRef.current !== null) {
      window.clearTimeout(quietTimerRef.current);
      quietTimerRef.current = null;
    }
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
  };

  const flushBatch = () => {
    clearTimers();
    const batch = queueRef.current.splice(0, queueRef.current.length);
    if (batch.length === 0) return;

    // Suppress desktop notifications whenever the user is actively viewing the window
    if (viewing()) return;

    const curPrefs = prefsRef.current;
    if (!curPrefs.enabled) return;

    if (curPrefs.sound) {
      playSoftChime();
    }

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        const primary = batch[batch.length - 1];
        const notification =
          batch.length === 1
            ? new Notification(batch[0].title, { body: batch[0].body })
            : new Notification(`Toki · ${batch.length} updates`, {
                body: batch
                  .slice(0, 3)
                  .map((ev) => `${ev.title}: ${ev.body}`)
                  .join('\n'),
              });

        notification.onclick = () => {
          window.focus();
          onNavigateRef.current?.(primary.target);
          notification.close();
        };
      } catch {
        // ignore notification constructor errors in restricted environments
      }
    }
  };

  // Clear unfocused (N) Toki badge and cancel pending desktop notifications when user returns
  useEffect(() => {
    const onActive = () => {
      if (!viewing()) return;
      if (unreadRef.current > 0) {
        unreadRef.current = 0;
        document.title = BASE_TITLE;
      }
      if (queueRef.current.length > 0) {
        queueRef.current.length = 0;
        clearTimers();
      }
    };

    window.addEventListener('focus', onActive);
    document.addEventListener('visibilitychange', onActive);
    return () => {
      window.removeEventListener('focus', onActive);
      document.removeEventListener('visibilitychange', onActive);
      clearTimers();
      document.title = BASE_TITLE;
    };
  }, []);

  useEffect(() => {
    const prev = prevRef.current;
    if (!prev) {
      prevRef.current = captureNotificationState(state);
      return;
    }

    const { next, events } = detectNotificationEvents(prev, state, prefsRef.current);
    prevRef.current = next;

    if (events.length === 0) return;

    // Do not fire desktop notifications or increment badge while the user is actively viewing Toki
    if (viewing()) return;

    unreadRef.current += events.length;
    document.title = `(${unreadRef.current}) ${BASE_TITLE}`;

    queueRef.current.push(...events);

    // 3,000 ms quiet window (reset on each incoming event)
    if (quietTimerRef.current !== null) {
      window.clearTimeout(quietTimerRef.current);
    }
    quietTimerRef.current = window.setTimeout(flushBatch, QUIET_WINDOW_MS);

    // 10,000 ms maximum batch delay (anchored to first event in batch)
    if (maxTimerRef.current === null) {
      maxTimerRef.current = window.setTimeout(flushBatch, MAX_BATCH_DELAY_MS);
    }
  }, [state]);
}
