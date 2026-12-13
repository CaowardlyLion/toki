import { useEffect, useRef } from 'react';
import type { ConsoleState } from '../shared/types.ts';
import { playSoftChime, type NotificationPrefs } from './notifications.ts';

const BATCH_WINDOW_MS = 3000;
const BASE_TITLE = 'Toki';

interface PendingNotifEvent {
  title: string;
  body: string;
}

interface StateSnapshot {
  managerMsgIds: Set<string>;
  openQuestionKeys: Set<string>;
  bulletinUpdatedAt: Map<string, string>;
  sessionStates: Map<string, string>;
  approvalIds: Map<string, string | undefined>;
}

function captureSnapshot(state: ConsoleState): StateSnapshot {
  const mgrMsgs = state.transcripts[state.managerId] ?? [];
  return {
    managerMsgIds: new Set(mgrMsgs.map((m) => m.id)),
    openQuestionKeys: new Set(
      state.questions.filter((q) => q.status === 'open').map((q) => q.key),
    ),
    bulletinUpdatedAt: new Map(state.bulletins.map((b) => [b.id, b.updatedAt])),
    sessionStates: new Map(state.sessions.map((s) => [s.id, s.state])),
    approvalIds: new Map(state.sessions.map((s) => [s.id, s.approval?.id])),
  };
}

export function useNotifications(state: ConsoleState, prefs: NotificationPrefs): void {
  const prevRef = useRef<StateSnapshot | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const queueRef = useRef<PendingNotifEvent[]>([]);
  const timerRef = useRef<number | null>(null);
  const unreadRef = useRef(0);

  // Reset unfocused (N) Toki title badge on window focus / tab visible
  useEffect(() => {
    const resetBadge = () => {
      if (unreadRef.current > 0) {
        unreadRef.current = 0;
        document.title = BASE_TITLE;
      }
    };
    const onVisibility = () => {
      if (!document.hidden) resetBadge();
    };
    window.addEventListener('focus', resetBadge);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', resetBadge);
      document.removeEventListener('visibilitychange', onVisibility);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      document.title = BASE_TITLE;
    };
  }, []);

  useEffect(() => {
    const prev = prevRef.current;
    const next = captureSnapshot(state);
    prevRef.current = next;

    // Skip initial mount snapshot
    if (!prev) return;

    const p = prefsRef.current;
    const events: PendingNotifEvent[] = [];

    // 1. Manager reply
    if (p.managerReply) {
      const mgrMsgs = state.transcripts[state.managerId] ?? [];
      for (const m of mgrMsgs) {
        if (
          !prev.managerMsgIds.has(m.id) &&
          m.role === 'assistant' &&
          m.kind !== 'compaction' &&
          !m.collapsed
        ) {
          const preview = m.text.replace(/^for-eric\s*/i, '').replace(/\s+/g, ' ').trim();
          events.push({
            title: 'Manager replied',
            body: preview.slice(0, 140) || 'New response from manager',
          });
        }
      }
    }

    // 2. New open questions
    if (p.newQuestion) {
      for (const q of state.questions) {
        if (q.status === 'open' && !prev.openQuestionKeys.has(q.key)) {
          events.push({
            title: 'New open question',
            body: q.question,
          });
        }
      }
    }

    // 3. Bulletin updates
    if (p.bulletinUpdate) {
      for (const b of state.bulletins) {
        const oldAt = prev.bulletinUpdatedAt.get(b.id);
        if (b.status === 'active' && oldAt && oldAt !== b.updatedAt) {
          events.push({
            title: 'Bulletin updated',
            body: b.title,
          });
        }
      }
    }

    // 4. Approval prompts, needs attention, and unrecovered errors
    for (const s of state.sessions) {
      if (s.archived) continue;
      const oldState = prev.sessionStates.get(s.id);
      const oldApprovalId = prev.approvalIds.get(s.id);

      if (p.approvalPrompt && s.approval && s.approval.id !== oldApprovalId) {
        events.push({
          title: `Approval needed · ${s.name}`,
          body: s.approval.command.slice(0, 120),
        });
      } else if (
        p.needsAttention &&
        s.state === 'needs_attention' &&
        oldState !== undefined &&
        oldState !== 'needs_attention'
      ) {
        events.push({
          title: `${s.name} needs attention`,
          body: s.stepText || 'Worker waiting for your input',
        });
      }

      if (
        p.unrecoveredError &&
        s.state === 'error' &&
        oldState !== undefined &&
        oldState !== 'error'
      ) {
        events.push({
          title: `Error · ${s.name}`,
          body: s.stepText || 'Session encountered an error',
        });
      }
    }

    if (events.length === 0) return;

    // Immediately reflect unfocused title badge count & batch desktop/audio alerts over 3s
    const unfocused = document.hidden || !document.hasFocus();
    if (unfocused) {
      unreadRef.current += events.length;
      document.title = `(${unreadRef.current}) ${BASE_TITLE}`;
    }

    queueRef.current.push(...events);

    if (timerRef.current === null) {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        const batch = queueRef.current.splice(0, queueRef.current.length);
        if (batch.length === 0) return;

        const curPrefs = prefsRef.current;
        if (!curPrefs.enabled) return;

        if (curPrefs.sound) {
          playSoftChime();
        }

        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            if (batch.length === 1) {
              new Notification(batch[0].title, { body: batch[0].body });
            } else {
              new Notification(`Toki · ${batch.length} updates`, {
                body: batch
                  .slice(0, 3)
                  .map((ev) => `${ev.title}: ${ev.body}`)
                  .join('\n'),
              });
            }
          } catch {
            // ignore notification constructor errors in restricted environments
          }
        }
      }, BATCH_WINDOW_MS);
    }
  }, [state]);
}
