import type { ConsoleState, TranscriptMessage } from '../shared/types.ts';

export interface NotificationPrefs {
  enabled: boolean;
  sound: boolean;
  managerReply: boolean;
  newQuestion: boolean;
  bulletinUpdate: boolean;
  approvalPrompt: boolean;
  needsAttention: boolean;
  unrecoveredError: boolean;
}

export type NotificationTarget =
  | { kind: 'chat' }
  | { kind: 'session'; sessionId: string }
  | { kind: 'question'; questionKey: string }
  | { kind: 'bulletin'; bulletinId: string };

export type NotificationEventKind =
  | 'managerReply'
  | 'newQuestion'
  | 'bulletinUpdate'
  | 'approvalPrompt'
  | 'needsAttention'
  | 'unrecoveredError';

export interface NotificationEvent {
  id: string;
  kind: NotificationEventKind;
  title: string;
  body: string;
  target: NotificationTarget;
}

const STORAGE_KEY = 'toki.notificationPrefs.v1';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  sound: false,
  managerReply: true,
  newQuestion: true,
  bulletinUpdate: false,
  approvalPrompt: true,
  needsAttention: true,
  unrecoveredError: true,
};

export function loadNotificationPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFS };
    return { ...DEFAULT_NOTIFICATION_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFS };
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export interface NotificationTrackerState {
  managerSessionId: string;
  managerWorking: boolean;
  lastManagerAssistantKey: string | null;
  pendingManagerReplyBody: string | null;
  openQuestionKeys: Set<string>;
  bulletinUpdatedAt: Map<string, string>;
  sessionStates: Map<string, string>;
  approvalIds: Map<string, string | undefined>;
}

function isManagerWorking(state: ConsoleState): boolean {
  const manager = state.sessions.find((s) => s.id === state.managerId);
  if (!manager) return false;
  return Boolean(
    manager.state === 'working' ||
      manager.compacting ||
      state.streams[state.managerId],
  );
}

function latestVisibleAssistantMessage(
  messages: TranscriptMessage[],
): { key: string; preview: string } | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role === 'assistant' && m.kind !== 'compaction' && !m.collapsed) {
      const key = m.id ?? `${i}:${m.at}:${m.text.slice(0, 48)}`;
      const preview = m.text
        .replace(/^for-eric\s*/i, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140);
      return { key, preview };
    }
  }
  return null;
}

export function captureNotificationState(state: ConsoleState): NotificationTrackerState {
  const mgrMsgs = state.transcripts[state.managerId] ?? [];
  const latest = latestVisibleAssistantMessage(mgrMsgs);
  return {
    managerSessionId: state.managerId,
    managerWorking: isManagerWorking(state),
    lastManagerAssistantKey: latest?.key ?? null,
    pendingManagerReplyBody: null,
    openQuestionKeys: new Set(
      state.questions.filter((q) => q.status === 'open').map((q) => q.key),
    ),
    bulletinUpdatedAt: new Map(state.bulletins.map((b) => [b.id, b.updatedAt])),
    sessionStates: new Map(state.sessions.map((s) => [s.id, s.state])),
    approvalIds: new Map(state.sessions.map((s) => [s.id, s.approval?.id])),
  };
}

/**
 * Pure state-diff event detector:
 * - Scopes manager reply detection to managerSessionId (switching managers resets without false alerts).
 * - Waits until manager `working` becomes false before emitting a manager reply notification.
 * - Detects newly created active bulletins (before !== b.updatedAt, including before === undefined).
 */
export function detectNotificationEvents(
  prev: NotificationTrackerState,
  state: ConsoleState,
  prefs: NotificationPrefs,
): { next: NotificationTrackerState; events: NotificationEvent[] } {
  const events: NotificationEvent[] = [];
  const next = captureNotificationState(state);

  // 1. Manager reply (scoped to managerSessionId, emitted only once working === false)
  if (prev.managerSessionId === state.managerId) {
    let pendingBody = prev.pendingManagerReplyBody;
    const mgrMsgs = state.transcripts[state.managerId] ?? [];
    const latest = latestVisibleAssistantMessage(mgrMsgs);

    if (latest && latest.key !== prev.lastManagerAssistantKey) {
      pendingBody = latest.preview || 'New response from manager';
    }

    if (!next.managerWorking && pendingBody !== null) {
      if (prefs.managerReply) {
        events.push({
          id: `mgr:${next.lastManagerAssistantKey ?? Date.now()}`,
          kind: 'managerReply',
          title: 'Manager replied',
          body: pendingBody,
          target: { kind: 'chat' },
        });
      }
      next.pendingManagerReplyBody = null;
    } else {
      next.pendingManagerReplyBody = pendingBody;
    }
  } else {
    // Manager session switched — reset pending state without triggering false alerts
    next.pendingManagerReplyBody = null;
  }

  // 2. New open questions
  if (prefs.newQuestion) {
    for (const q of state.questions) {
      if (q.status === 'open' && !prev.openQuestionKeys.has(q.key)) {
        events.push({
          id: `q:${q.key}`,
          kind: 'newQuestion',
          title: 'New open question',
          body: q.question,
          target: { kind: 'question', questionKey: q.key },
        });
      }
    }
  }

  // 3. New or updated active bulletins (before !== b.updatedAt, including before === undefined!)
  if (prefs.bulletinUpdate) {
    for (const b of state.bulletins) {
      if (b.status !== 'active') continue;
      const before = prev.bulletinUpdatedAt.get(b.id);
      if (before !== b.updatedAt) {
        events.push({
          id: `b:${b.id}:${b.updatedAt}`,
          kind: 'bulletinUpdate',
          title: before === undefined ? 'New bulletin' : 'Bulletin updated',
          body: b.title,
          target: { kind: 'bulletin', bulletinId: b.id },
        });
      }
    }
  }

  // 4. Approval prompts, needs attention, and unrecovered errors
  for (const s of state.sessions) {
    if (s.archived) continue;
    const oldState = prev.sessionStates.get(s.id);
    const oldApprovalId = prev.approvalIds.get(s.id);

    if (prefs.approvalPrompt && s.approval && s.approval.id !== oldApprovalId) {
      events.push({
        id: `appr:${s.id}:${s.approval.id}`,
        kind: 'approvalPrompt',
        title: `Approval needed · ${s.name}`,
        body: s.approval.live?.title ?? s.approval.command.slice(0, 120),
        target: { kind: 'session', sessionId: s.id },
      });
    } else if (
      prefs.needsAttention &&
      s.state === 'needs_attention' &&
      oldState !== undefined &&
      oldState !== 'needs_attention'
    ) {
      events.push({
        id: `attn:${s.id}:${s.updatedAt}`,
        kind: 'needsAttention',
        title: `${s.name} needs attention`,
        body: s.stepText || 'Worker waiting for your input',
        target: { kind: 'session', sessionId: s.id },
      });
    }

    if (
      prefs.unrecoveredError &&
      s.state === 'error' &&
      oldState !== undefined &&
      oldState !== 'error'
    ) {
      events.push({
        id: `err:${s.id}:${s.updatedAt}`,
        kind: 'unrecoveredError',
        title: `Error · ${s.name}`,
        body: s.stepText || 'Session encountered an error',
        target: { kind: 'session', sessionId: s.id },
      });
    }
  }

  return { next, events };
}

export function playSoftChime(): void {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12); // A5
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore audio block
  }
}
