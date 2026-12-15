import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AgentView,
  BtwAnswer,
  BulletinView,
  InlineComment,
  PendingMessageView,
  ProjectItem,
  StreamDraft,
  TextAnchor,
  ToolCallRecord,
  TranscriptMessage,
} from '../../shared/types.ts';
import { stripForEricMarker } from '../../shared/links.ts';
import { isNativePi } from '../../shared/sessionControls.ts';
import {
  extractConsoleSessionId,
  formatShortTime,
  groupChat,
  joinToolRuns,
  messageKey,
  messageThinking,
  messageTools,
  type ChatItem,
  type JoinedToolRunItem,
} from '../chatItems.ts';
import { toolLabel, toolSummary } from '../toolLabels.ts';
import { useSmoothScroll } from '../useSmoothScroll.ts';
import { useStreamReveal } from '../useStreamReveal.ts';
import { usePresence } from '../usePresence.ts';
import { isWindowActive, subscribeWindowActivity } from '../windowActivity.ts';
import {
  Art,
  Badge,
  ForceSendDial,
  Icon,
  SteeringGears,
  ThinkingDial,
} from './icons.tsx';
import { Markdown, type MarkdownCallbacks } from './Markdown.tsx';
import { ToolCall } from './ToolCall.tsx';
import { HtmlRender } from './HtmlRender.tsx';
import {
  CommentedMessage,
  InlineComments,
  useInlineComments,
} from './InlineComments.tsx';
import './transcript.css';

// Exact 33 rotating ThinkingStatus verbs from Section 7.3
export const THINKING_VERBS = [
  'Pondering',
  'Mulling',
  'Percolating',
  'Tinkering',
  'Noodling',
  'Puzzling',
  'Brewing',
  'Untangling',
  'Sleuthing',
  'Scheming',
  'Cogitating',
  'Whirring',
  'Winding the gears',
  'Ruminating',
  'Musing',
  'Exploring',
  'Deliberating',
  'Calibrating',
  'Assembling',
  'Meshing',
  'Calculating',
  'Computing',
  'Measuring',
  'Timing',
  'Chiming',
  'Tuning',
  'Synchronizing',
  'Spinning',
  'Cycling',
  'Ratcheting',
  'Ticking',
  'Oscillating',
  'Winding',
] as const;

const THINKING_ROTATE_MS = 4_800;

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function pendingStatusOf(p: PendingMessageView): 'queued' | 'sending' | 'missing' {
  return p.state ?? p.status ?? 'queued';
}

function groupPendingMessages(items: PendingMessageView[]): PendingMessageView[][] {
  const groups: PendingMessageView[][] = [];
  for (const item of items) {
    const st = pendingStatusOf(item);
    if (st === 'missing') {
      // Each missing message stays in its own card
      groups.push([item]);
    } else {
      const prev = groups[groups.length - 1];
      if (prev && pendingStatusOf(prev[0]) !== 'missing') {
        prev.push(item);
      } else {
        groups.push([item]);
      }
    }
  }
  return groups;
}

export function ThinkingStatus({
  compacting = false,
  hidden = false,
}: {
  compacting?: boolean;
  hidden?: boolean;
}) {
  const [verbIdx, setVerbIdx] = useState<number>(() =>
    Math.floor(Math.random() * THINKING_VERBS.length),
  );
  const [windowActive, setWindowActive] = useState<boolean>(isWindowActive);
  const [reduced, setReduced] = useState<boolean>(readReducedMotion);

  useEffect(() => subscribeWindowActivity(setWindowActive), []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (compacting || hidden || !windowActive || reduced) return;
    const id = window.setInterval(() => {
      // Random offset 1..32 so the next verb never repeats the current one
      const offset = 1 + Math.floor(Math.random() * (THINKING_VERBS.length - 1));
      setVerbIdx((i) => (i + offset) % THINKING_VERBS.length);
    }, THINKING_ROTATE_MS);
    return () => window.clearInterval(id);
  }, [compacting, hidden, windowActive, reduced]);

  return (
    <div className="working-row thinking-status" role="status" aria-live="polite">
      <ThinkingDial size={16} />
      <span className="thinking-status-text">
        {compacting ? 'Compacting context' : `${THINKING_VERBS[verbIdx]}…`}
      </span>
    </div>
  );
}

/**
 * Isolated `/btw` side-answer cards designed to mount above the composer inside `.chat-composer`
 * (NOT inside the scrolling `.messages` transcript!).
 */
export function SideAnswers({
  answers,
  onDismiss,
  callbacks,
}: {
  answers: BtwAnswer[];
  onDismiss?: (id: string) => void;
  callbacks?: MarkdownCallbacks;
}) {
  if (answers.length === 0) return null;

  return (
    <div className="side-answers" aria-live="polite">
      {answers.map((b) => (
        <div key={b.id} className="btw-card">
          <div className="btw-card-head">
            <div className="btw-card-title">
              <span className="btw-badge">/btw</span>
              <strong className="btw-question">{b.question}</strong>
            </div>
            {onDismiss && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => onDismiss(b.id)}
                aria-label="Dismiss side answer"
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>
          <div className="btw-card-body">
            {b.error ? (
              <span className="btw-error" role="alert">
                {b.error}
              </span>
            ) : b.answer ? (
              callbacks ? (
                <Markdown text={b.answer} callbacks={callbacks} streaming={b.streaming} />
              ) : (
                b.answer
              )
            ) : (
              <span className="btw-pending">Thinking in isolated Pi process…</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function formatProjectLabel(project: string, projects?: ProjectItem[]): string {
  const hit = projects?.find((p) => p.id === project || p.title === project);
  if (hit) return hit.title;
  if (!project.includes(' ') && /[-_]/.test(project)) {
    return project
      .split(/[-_]+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }
  return project;
}

function resolveWorkerSession(
  sessions: AgentView[],
  opts: { sessionId?: string; text?: string; name?: string },
): AgentView | undefined {
  const rawId = opts.sessionId ?? (opts.text ? extractConsoleSessionId(opts.text) : undefined);
  if (rawId) {
    const low = rawId.toLowerCase();
    const byId = sessions.find((s) => s.id.toLowerCase().startsWith(low));
    if (byId) return byId;
  }
  if (opts.name) {
    const low = opts.name.toLowerCase();
    const byName = sessions.find((s) => s.name.toLowerCase() === low);
    if (byName) return byName;
  }
  return undefined;
}

function cleanConsoleLine(text: string, workerName?: string): string {
  let clean = text.replace(/^\[Console\]\s*/, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
  if (workerName) {
    const escaped = workerName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp(`^${escaped}\\s*(?:\\([^)]*\\))?\\s*[:—-]?\\s*`, 'i'), '');
  }
  return clean;
}

function formatToolRunLabel(tools: ToolCallRecord[]): string {
  const n = tools.length;
  const running = tools.some((t) => t.status === 'running');
  const names = new Set(tools.map((t) => t.name));

  if (names.size === 1) {
    const only = tools[0].name;
    if (only === 'bash' || only === 'run_command') {
      return running
        ? `Running ${n} ${n === 1 ? 'command' : 'commands'}`
        : `Ran ${n} ${n === 1 ? 'command' : 'commands'}`;
    }
    if (only === 'read_file' || only === 'read') {
      return running
        ? `Reading ${n} ${n === 1 ? 'file' : 'files'}`
        : `Read ${n} ${n === 1 ? 'file' : 'files'}`;
    }
    if (only === 'edit_file' || only === 'edit') {
      return running
        ? `Editing ${n} ${n === 1 ? 'file' : 'files'}`
        : `Edited ${n} ${n === 1 ? 'file' : 'files'}`;
    }
    if (only === 'write_file' || only === 'write') {
      return running
        ? `Writing ${n} ${n === 1 ? 'file' : 'files'}`
        : `Wrote ${n} ${n === 1 ? 'file' : 'files'}`;
    }
    if (only === 'grep' || only === 'find_files') {
      return running
        ? `Searching ${n} ${n === 1 ? 'query' : 'queries'}`
        : `Searched ${n} ${n === 1 ? 'query' : 'queries'}`;
    }
    if (only === 'gh_pr_status') {
      return running
        ? `Checking ${n} ${n === 1 ? 'PR' : 'PRs'}`
        : `Checked ${n} ${n === 1 ? 'PR' : 'PRs'}`;
    }
    if (only === 'mux_spawn_session') {
      return `Spawned ${n} ${n === 1 ? 'worker' : 'workers'}`;
    }
    if (only === 'mux_write_to_session') {
      return n === 1 ? 'Sent to agent' : `Sent to ${n} agents`;
    }
    if (only === 'mux_list_sessions' || only === 'mcp__toshi__mux_list_sessions') {
      return 'Checked sessions';
    }
    const label = toolLabel(only, tools[0].input);
    return n === 1 ? label : `${label} (${n})`;
  }

  return running
    ? `Running ${n} ${n === 1 ? 'tool' : 'tools'}`
    : `Checked ${n} ${n === 1 ? 'tool' : 'tools'}`;
}

function ThinkingRow({
  thinking,
  defaultOpen = false,
}: {
  thinking: string | string[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { mounted, closing } = usePresence(open);
  const body = Array.isArray(thinking) ? thinking.join('\n\n') : thinking;
  if (!body.trim()) return null;

  return (
    <div className="thinking-row">
      <button
        type="button"
        className={`editorial-toggle thinking-toggle${open ? ' open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="thinking-label">Thinking</span>
        <Icon name="chevron" size={14} className="row-chevron" />
      </button>
      {mounted && (
        <div className={`reveal${closing ? ' closing' : ''}`}>
          <div className="reveal-inner">
            <div className="thinking-body">{body}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ToolRunRow({
  tools,
  sessionId,
  defaultOpen = false,
}: {
  tools: ToolCallRecord[];
  sessionId?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { mounted, closing } = usePresence(open);

  if (tools.length === 0) return null;

  const running = tools.some((t) => t.status === 'running');
  const hasError = tools.some((t) => t.status === 'error' || Boolean(t.isError));
  const label = formatToolRunLabel(tools);
  const summary = tools
    .map((t) => toolSummary(t))
    .filter(Boolean)
    .slice(0, 2)
    .join(' · ');

  return (
    <div className={`tool-run${running ? ' is-active' : ''}${hasError ? ' is-error' : ''}`}>
      <button
        type="button"
        className={`editorial-toggle tool-run-toggle${open ? ' open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {running && <Icon name="working" size={14} className="tool-call-status" />}
        <span className="tc-label tool-run-label">{label}</span>
        {summary && <span className="tool-run-summary">{summary}</span>}
        <Icon name="chevron" size={14} className="row-chevron" />
      </button>
      {mounted && (
        <div className={`reveal${closing ? ' closing' : ''}`}>
          <div className="reveal-inner">
            <div className="tool-run-list">
              {tools.map((t) => (
                <ToolCall key={t.id} tool={t} sessionId={sessionId} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FoldableRow({
  entryKey,
  badgeId,
  badgeIsManager = false,
  label,
  preview,
  meta,
  title,
  failCount = 0,
  children,
}: {
  entryKey?: string;
  badgeId: string;
  badgeIsManager?: boolean;
  label: string;
  preview: string;
  meta?: string;
  title?: string;
  failCount?: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { mounted, closing } = usePresence(open);

  return (
    <div className="mini-row" data-entry-key={entryKey}>
      <button
        type="button"
        className={`mini-head${open ? ' open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={title}
      >
        <Badge id={badgeId} isManager={badgeIsManager} size={16} className="mini-head-badge" />
        <span className={`mini-head-label${preview ? '' : ' mini-head-label-wide'}`}>{label}</span>
        {preview && <span className="mini-head-preview">{preview}</span>}
        {(failCount > 0 || meta) && (
          <span className="mini-head-meta">
            {failCount > 0 && <span className="mini-head-fail">{failCount} failed</span>}
            {meta && <span>{meta}</span>}
          </span>
        )}
        <Icon name="chevron" size={14} className="row-chevron" />
      </button>
      {mounted && (
        <div className={`reveal${closing ? ' closing' : ''}`}>
          <div className="reveal-inner">
            <div className="mini-body">{children}</div>
          </div>
        </div>
      )}
    </div>
  );
}

function LiveStreamEntry({
  session,
  stream,
  callbacks,
  compact,
  hidden,
}: {
  session: AgentView;
  stream: StreamDraft;
  callbacks: MarkdownCallbacks;
  compact: boolean;
  hidden: boolean;
}) {
  const rawClean = useMemo(() => stripForEricMarker(stream.text).text, [stream.text]);
  const paced = useStreamReveal(rawClean, !stream.done);
  const authorName = session.isManager ? 'Manager' : session.name;

  return (
    <div className="entry entry-assistant">
      <div className="entry-gutter">
        <Badge id={session.id} isManager={session.isManager} size={compact ? 20 : 28} working />
      </div>
      <div className="entry-content">
        <div className="author">
          <span className="entry-author">{authorName}</span>
          <span className="meta">Streaming</span>
        </div>
        {stream.thinking && <ThinkingRow thinking={stream.thinking} />}
        {stream.tools && stream.tools.length > 0 && (
          <ToolRunRow
            tools={stream.tools}
            sessionId={session.id}
            defaultOpen={stream.tools.some((t) => t.status === 'running')}
          />
        )}
        {paced ? (
          <div className="entry-prose-wrap">
            <div className="entry-prose">
              <Markdown text={paced} callbacks={callbacks} streaming />
            </div>
          </div>
        ) : (
          <ThinkingStatus hidden={hidden} />
        )}
      </div>
    </div>
  );
}

function QueuedGroupCard({
  group,
  isFirstQueued,
  canForce,
  onForceSend,
  onDismissPending,
  onOpenImage,
}: {
  group: PendingMessageView[];
  isFirstQueued: boolean;
  canForce: boolean;
  onForceSend?: () => void | Promise<void>;
  onDismissPending?: (id: number | string) => void;
  onOpenImage?: (src: string, alt?: string) => void;
}) {
  const [forceTurns, setForceTurns] = useState(0);
  const [forcing, setForcing] = useState(false);
  const [forceError, setForceError] = useState<string | null>(null);

  const isMissing = pendingStatusOf(group[0]) === 'missing';

  const handleForce = async () => {
    if (forcing || !onForceSend) return;
    setForcing(true);
    setForceError(null);
    setForceTurns((t) => t + 1);
    try {
      await onForceSend();
    } catch (err) {
      setForceError(err instanceof Error ? err.message : 'Failed to force send');
    } finally {
      setForcing(false);
    }
  };

  return (
    <div className={`queued-item fresh${isMissing ? ' missing' : ''}`}>
      {!isMissing && (
        <div className="queued-item-bg" aria-hidden="true">
          <SteeringGears turns={forceTurns} />
        </div>
      )}
      <div className="queued-item-head">
        <span className="queued-item-title">
          {isMissing ? 'Not received.' : 'Steering.'}
        </span>
        <div className="queued-item-actions">
          {!isMissing && isFirstQueued && canForce && onForceSend && (
            <button
              type="button"
              className="ghost small queued-force-btn"
              disabled={forcing}
              aria-busy={forcing}
              onClick={handleForce}
            >
              <ForceSendDial turns={forceTurns} />
              <span>{forcing ? 'Sending…' : 'Force send'}</span>
            </button>
          )}
          {isMissing && onDismissPending && (
            <button
              type="button"
              className="ghost small"
              onClick={() => onDismissPending(group[0].id)}
            >
              Dismiss
            </button>
          )}
        </div>
      </div>

      {forceError && (
        <div className="queued-item-error" role="alert">
          {forceError}
        </div>
      )}

      <div className="queued-item-list">
        {group.map((msg) => (
          <div key={String(msg.id)} className="queued-item-msg">
            {msg.text && <div className="queued-item-body">{msg.text}</div>}
            {msg.images && msg.images.length > 0 && (
              <div className="entry-images">
                {msg.images.map((img) => (
                  <button
                    key={img.url}
                    type="button"
                    className="image-open entry-image-btn"
                    aria-label={`View ${img.name}`}
                    onClick={() => onOpenImage?.(img.url, img.name)}
                  >
                    <img src={img.url} alt={img.name} className="entry-image-thumb" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export interface MessageListProps {
  session: AgentView;
  messages: TranscriptMessage[];
  stream?: StreamDraft | null;
  pending?: PendingMessageView[];
  /** Kept optional for backwards compatibility; use exported <SideAnswers /> in .chat-composer */
  btwAnswers?: BtwAnswer[];
  inlineComments?: InlineComment[];
  projects?: ProjectItem[];
  bulletins?: BulletinView[];
  /** When true, renders the adaptive CSS Grid Projects view inside .messages */
  projectView?: boolean;
  /** Hides .messages with the HTML `hidden` attribute while preserving mount & scroll state */
  hidden?: boolean;
  foldUpdates?: boolean;
  compact?: boolean;
  earlierAvailable?: boolean;
  onLoadEarlier?: () => void;
  onForceSend?: () => void | Promise<void>;
  onDismissPending?: (id: number | string) => void;
  onDismissBtw?: (id: string) => void;
  onSaveInlineComment?: (
    messageId: string,
    quote: string,
    comment: string,
    anchor?: TextAnchor,
  ) => void;
  onOpenBulletins?: (projectId?: string) => void;
  onDismissProject?: (projectId: string) => void;
  onRestoreProject?: (projectId: string) => void;
  callbacks: MarkdownCallbacks;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
}

export function MessageList({
  session,
  messages,
  stream,
  pending = [],
  inlineComments = [],
  projects,
  bulletins = [],
  projectView = false,
  hidden = false,
  foldUpdates = false,
  compact = false,
  earlierAvailable = false,
  onLoadEarlier,
  onForceSend,
  onDismissPending,
  onSaveInlineComment,
  onOpenBulletins,
  onDismissProject,
  onRestoreProject,
  callbacks,
  scrollRef: externalScrollRef,
}: MessageListProps) {
  const internalRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = externalScrollRef ?? internalRef;
  const [prependSignal, setPrependSignal] = useState(0);

  // Projects grid filter & local dismissed state
  const [focusedProjects, setFocusedProjects] = useState<string[]>([]);
  const [localDismissedIds, setLocalDismissedIds] = useState<Set<string>>(() => {
    const seeded = new Set<string>();
    for (const p of projects ?? []) {
      if (p.dismissed) seeded.add(p.id);
    }
    return seeded;
  });
  const [dismissedExpanded, setDismissedExpanded] = useState(false);

  // Register visible root with InlineComments context outside .messages
  const inlineCtx = useInlineComments();
  useEffect(() => {
    if (!inlineCtx.hasProvider || compact) return;
    if (!hidden && scrollRef.current) {
      inlineCtx.setRoot(scrollRef.current);
      return () => {
        inlineCtx.setRoot(null);
      };
    }
    return undefined;
  }, [inlineCtx.hasProvider, inlineCtx.setRoot, compact, hidden, scrollRef]);

  const hasLiveStreamText = Boolean(stream?.text.trim());
  const items = useMemo(
    () => joinToolRuns(groupChat(messages, foldUpdates), { hasLiveStreamText }),
    [messages, foldUpdates, hasLiveStreamText],
  );

  const sessionPending = useMemo(
    () => pending.filter((p) => p.sessionId === session.id),
    [pending, session.id],
  );
  const waitingGroups = useMemo(() => groupPendingMessages(sessionPending), [sessionPending]);
  const firstQueuedIdx = useMemo(
    () => waitingGroups.findIndex((g) => pendingStatusOf(g[0]) === 'queued'),
    [waitingGroups],
  );

  const focusKey = focusedProjects.join('|');
  const contentSignal =
    messages.length * 1000 +
    (stream?.text.length ?? 0) +
    sessionPending.length * 100;

  const { capturePrependAnchor } = useSmoothScroll(scrollRef, {
    depsKey: `${session.id}:${projectView ? 'projects' : compact ? 'compact' : 'chat'}`,
    contentSignal,
    active: !hidden,
    hasContent: messages.length > 0 || Boolean(stream) || sessionPending.length > 0,
    mode: projectView ? 'projects' : 'chat',
    focusKey,
    prependSignal,
  });

  const handleLoadEarlier = () => {
    if (!onLoadEarlier) return;
    capturePrependAnchor();
    onLoadEarlier();
    setPrependSignal((n) => n + 1);
  };

  const renderMessageInner = (
    m: TranscriptMessage,
    key: string,
    insideFold = false,
  ) => {
    const isUser = m.role === 'user';
    const stripped = isUser ? m.text : stripForEricMarker(m.text).text;
    const shortTime = formatShortTime(m.at);
    const thinking = messageThinking(m);
    const tools = messageTools(m);

    if (insideFold) {
      return (
        <div
          key={key}
          className="mini-entry"
          data-comment-item={key}
          data-comment-message-id={key}
        >
          <div className="mini-entry-head">
            <strong>{m.kind === 'console' ? 'Console wake' : m.author ?? m.role}</strong>
            <span className="tabular">{shortTime}</span>
          </div>
          {thinking.length > 0 && <ThinkingRow thinking={thinking} />}
          {tools.length > 0 && <ToolRunRow tools={tools} sessionId={session.id} />}
          {stripped && (
            <div className="mini-entry-body">
              <Markdown text={stripped} callbacks={callbacks} />
            </div>
          )}
        </div>
      );
    }

    if (isUser) {
      return (
        <div key={key} className="entry entry-user" data-entry-key={key} title={shortTime}>
          <div className="entry-gutter" aria-hidden="true" />
          <div className="entry-content">
            <div className="entry-user-bubble">
              <CommentedMessage text={m.text} />
            </div>
            {m.images && m.images.length > 0 && (
              <div className="entry-images">
                {m.images.map((img) => (
                  <button
                    key={img.url}
                    type="button"
                    className="image-open entry-image-btn"
                    aria-label={`View ${img.name}`}
                    onClick={() => callbacks.onOpenImage?.(img.url, img.name)}
                  >
                    <img src={img.url} alt={img.name} className="entry-image-thumb" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    const authorName = m.author ?? (session.isManager ? 'Manager' : session.name);
    const projectLabel = m.project ? formatProjectLabel(m.project, projects) : null;
    const isFinalReply =
      !m.failed &&
      Boolean(stripped.trim()) &&
      (m.stopReason ?? '').trim() !== 'toolUse';

    return (
      <div
        key={key}
        className="entry entry-assistant"
        data-entry-key={key}
        data-comment-item={key}
        data-comment-message-id={key}
      >
        <div className="entry-gutter">
          <Badge
            id={m.authorSessionId ?? session.id}
            isManager={m.authorSessionId ? false : session.isManager}
            size={compact ? 20 : 28}
          />
        </div>
        <div className="entry-content">
          <div className="author">
            <span className="entry-author">{authorName}</span>
            {projectLabel && <span className="entry-project-tag">{projectLabel}</span>}
            {shortTime && <span className="meta tabular">{shortTime}</span>}
          </div>

          {thinking.length > 0 && <ThinkingRow thinking={thinking} />}
          {tools.length > 0 && <ToolRunRow tools={tools} sessionId={session.id} />}

          {stripped && (
            <div className="entry-prose-wrap">
              <div className={`entry-prose${isFinalReply ? ' final-reply' : ''}`}>
                <Markdown text={stripped} callbacks={callbacks} />
              </div>
            </div>
          )}
          {m.htmlRender && <HtmlRender html={m.htmlRender} />}
        </div>
      </div>
    );
  };

  const renderJoinedToolRun = (item: JoinedToolRunItem) => {
    const reply = item.replyMessage;
    const displayText = item.finalNarration
      ? item.finalNarration
      : reply
        ? stripForEricMarker(reply.text).text
        : '';
    const authorName = reply?.author ?? (session.isManager ? 'Manager' : session.name);
    const projectLabel = item.project ? formatProjectLabel(item.project, projects) : null;
    const shortTime = formatShortTime(item.lastAt);
    const commentId = reply?.id ?? item.id;

    return (
      <div
        key={item.key}
        className="entry entry-assistant"
        data-entry-key={item.key}
        data-comment-item={commentId}
        data-comment-message-id={commentId}
      >
        <div className="entry-gutter">
          <Badge
            id={reply?.authorSessionId ?? session.id}
            isManager={reply?.authorSessionId ? false : session.isManager}
            size={compact ? 20 : 28}
          />
        </div>
        <div className="entry-content">
          <div className="author">
            <span className="entry-author">{authorName}</span>
            {projectLabel && <span className="entry-project-tag">{projectLabel}</span>}
            {shortTime && <span className="meta tabular">{shortTime}</span>}
          </div>

          {item.thinking.length > 0 && <ThinkingRow thinking={item.thinking} />}
          {item.tools.length > 0 && <ToolRunRow tools={item.tools} sessionId={session.id} />}

          {displayText && (
            <div className="entry-prose-wrap">
              <div className={`entry-prose${item.isFinalReply ? ' final-reply' : ''}`}>
                <Markdown text={displayText} callbacks={callbacks} />
              </div>
            </div>
          )}
          {reply?.htmlRender && <HtmlRender html={reply.htmlRender} />}
        </div>
      </div>
    );
  };

  const renderItem = (item: ChatItem) => {
    if (item.kind === 'compaction') {
      return (
        <div key={item.key} className="compaction-divider" data-entry-key={item.key} tabIndex={0}>
          <span>Context compacted</span>
          <span className="compaction-time">{formatShortTime(item.at)}</span>
        </div>
      );
    }

    if (item.kind === 'answer') {
      return (
        <div key={item.key} className="answer-row" data-entry-key={item.key}>
          <Icon name="check" size={14} />
          <div className="answer-row-text">{item.message.text}</div>
          <span className="entry-time tabular">{formatShortTime(item.message.at)}</span>
        </div>
      );
    }

    if (item.kind === 'tool-run') {
      return renderJoinedToolRun(item);
    }

    if (item.kind === 'update') {
      const worker = resolveWorkerSession(callbacks.sessions, {
        sessionId: item.message.authorSessionId,
        text: item.message.text,
        name: item.workerName,
      });
      const label = item.workerName ?? worker?.name ?? 'Console';
      const preview = cleanConsoleLine(item.message.text, item.workerName);

      return (
        <FoldableRow
          key={item.key}
          entryKey={item.key}
          badgeId={worker?.id ?? label}
          badgeIsManager={Boolean(worker?.isManager)}
          label={label}
          preview={preview}
          title={formatShortTime(item.message.at)}
        >
          {renderMessageInner(item.message, item.key, true)}
        </FoldableRow>
      );
    }

    if (item.kind === 'run') {
      const hasAssistant = item.items.some((sub) => sub.message.role === 'assistant');
      const lastAssistant = [...item.items]
        .reverse()
        .find((sub) => sub.message.role === 'assistant');

      const range =
        formatShortTime(item.firstAt) === formatShortTime(item.lastAt)
          ? formatShortTime(item.lastAt)
          : `${formatShortTime(item.firstAt)} – ${formatShortTime(item.lastAt)}`;

      if (hasAssistant && lastAssistant) {
        const preview =
          stripForEricMarker(lastAssistant.message.text).text.replace(/\s+/g, ' ').trim() ||
          item.preview;
        return (
          <FoldableRow
            key={item.key}
            entryKey={item.key}
            badgeId={session.id}
            badgeIsManager={session.isManager}
            label={session.isManager ? 'Manager' : session.name}
            preview={preview}
            meta={`${item.items.length} steps`}
            title={range}
            failCount={item.failCount}
          >
            {item.items.map((sub, i) =>
              renderMessageInner(sub.message, sub.key || messageKey(sub.message, i), true),
            )}
          </FoldableRow>
        );
      }

      const workerNames: string[] = [];
      for (const sub of item.items) {
        const name =
          (sub.kind === 'update' ? sub.workerName : sub.message.author) ?? 'Console';
        if (!workerNames.includes(name)) workerNames.push(name);
      }
      const firstSub = item.items[0];
      const firstWorker = resolveWorkerSession(callbacks.sessions, {
        sessionId: firstSub.message.authorSessionId,
        text: firstSub.message.text,
        name: firstSub.kind === 'update' ? firstSub.workerName : firstSub.message.author,
      });

      const multiWorker = workerNames.length > 1;
      const label = workerNames.join(', ');
      const preview = multiWorker ? '' : item.preview;

      return (
        <FoldableRow
          key={item.key}
          entryKey={item.key}
          badgeId={firstWorker?.id ?? workerNames[0] ?? item.id}
          badgeIsManager={Boolean(firstWorker?.isManager)}
          label={label}
          preview={preview}
          meta={multiWorker ? undefined : `${item.items.length} steps`}
          title={range}
          failCount={item.failCount}
        >
          {item.items.map((sub, i) =>
            renderMessageInner(sub.message, sub.key || messageKey(sub.message, i), true),
          )}
        </FoldableRow>
      );
    }

    if (item.foldable) {
      const m = item.message;
      const isManagerMsg = m.role === 'assistant';
      const worker = !isManagerMsg
        ? resolveWorkerSession(callbacks.sessions, {
            sessionId: m.authorSessionId,
            text: m.text,
            name: m.author,
          })
        : undefined;
      const label = isManagerMsg
        ? m.author ?? (session.isManager ? 'Manager' : session.name)
        : worker?.name ?? m.author ?? 'Worker';
      const preview = stripForEricMarker(m.text).text.replace(/\s+/g, ' ').trim();
      const stepCount = messageTools(m).length;

      return (
        <FoldableRow
          key={item.key}
          entryKey={item.key}
          badgeId={isManagerMsg ? session.id : worker?.id ?? label}
          badgeIsManager={isManagerMsg ? Boolean(session.isManager) : Boolean(worker?.isManager)}
          label={label}
          preview={preview}
          meta={stepCount > 0 ? `${stepCount} ${stepCount === 1 ? 'step' : 'steps'}` : undefined}
          title={formatShortTime(m.at)}
        >
          {renderMessageInner(m, item.key, true)}
        </FoldableRow>
      );
    }

    return renderMessageInner(item.message, item.key, false);
  };

  // --- Projects Grid View (sibling mounted inside ThreadFind with `.messages` root) ---
  const projectColumns = useMemo(() => {
    if (!projectView) return { shown: [], activeProjects: [], dismissedProjects: [] };
    const list = projects ?? [];
    const activeProjects = list.filter((p) => !localDismissedIds.has(p.id) && !p.dismissed);
    const dismissedProjects = list.filter((p) => localDismissedIds.has(p.id) || Boolean(p.dismissed));
    const activeSet = new Set(activeProjects.flatMap((p) => [p.id, p.title]));

    const cols: Array<{
      key: string;
      id?: string;
      title: string;
      items: ChatItem[];
      messageCount: number;
      bulletinCount: number;
      canDismiss: boolean;
    }> = [];

    for (const p of activeProjects) {
      const msgs = messages.filter(
        (m) => m.kind !== 'compaction' && (m.project === p.id || m.project === p.title),
      );
      const bCount = bulletins.filter(
        (b) =>
          b.status === 'active' &&
          (b.project === p.id || b.project === p.title),
      ).length;
      cols.push({
        key: p.id,
        id: p.id,
        title: p.title,
        items: joinToolRuns(groupChat(msgs, true)),
        messageCount: msgs.length,
        bulletinCount: bCount,
        canDismiss: true,
      });
    }

    const otherMsgs = messages.filter(
      (m) => m.kind !== 'compaction' && (!m.project || !activeSet.has(m.project)),
    );
    cols.push({
      key: '__other__',
      title: 'Other',
      items: joinToolRuns(groupChat(otherMsgs, true)),
      messageCount: otherMsgs.length,
      bulletinCount: 0,
      canDismiss: false,
    });

    const shown =
      focusedProjects.length === 0
        ? cols
        : cols.filter((c) => focusedProjects.includes(c.key));

    return { shown, activeProjects, dismissedProjects };
  }, [projectView, projects, localDismissedIds, messages, bulletins, focusedProjects]);

  const toggleProjectFocus = (key: string) => {
    setFocusedProjects((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      return [...prev, key];
    });
  };

  if (projectView) {
    const { shown, activeProjects, dismissedProjects } = projectColumns;
    const focusClass =
      shown.length === 1 ? ' focus-1' : shown.length === 2 ? ' focus-2' : '';

    return (
      <div ref={scrollRef} className="messages projects-messages" hidden={hidden}>
        <div className="projects-screen">
          <div className="projects-filter-bar">
            <div className="projects-filter-row" role="tablist" aria-label="Filter projects">
              <button
                type="button"
                role="tab"
                aria-selected={focusedProjects.length === 0}
                className={`projects-filter-btn${focusedProjects.length === 0 ? ' active' : ''}`}
                onClick={() => setFocusedProjects([])}
              >
                All projects
              </button>
              {activeProjects.map((proj) => {
                const active = focusedProjects.includes(proj.id);
                return (
                  <button
                    key={proj.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`projects-filter-btn${active ? ' active' : ''}`}
                    onClick={() => toggleProjectFocus(proj.id)}
                  >
                    {proj.title}
                  </button>
                );
              })}
              <button
                type="button"
                role="tab"
                aria-selected={focusedProjects.includes('__other__')}
                className={`projects-filter-btn${focusedProjects.includes('__other__') ? ' active' : ''}`}
                onClick={() => toggleProjectFocus('__other__')}
              >
                Other
              </button>
            </div>

            {dismissedProjects.length > 0 && (
              <div className="projects-dismissed-bar">
                <button
                  type="button"
                  className="projects-dismissed-toggle"
                  aria-expanded={dismissedExpanded}
                  onClick={() => setDismissedExpanded((v) => !v)}
                >
                  <Icon
                    name="chevron"
                    size={14}
                    className={`row-chevron${dismissedExpanded ? ' open' : ''}`}
                  />
                  <span>Dismissed projects ({dismissedProjects.length})</span>
                </button>
                {dismissedExpanded && (
                  <div className="projects-dismissed-list">
                    {dismissedProjects.map((proj) => (
                      <span key={proj.id} className="projects-dismissed-item">
                        <span>{proj.title}</span>
                        <button
                          type="button"
                          className="project-col-link"
                          onClick={() => {
                            setLocalDismissedIds((prev) => {
                              const next = new Set(prev);
                              next.delete(proj.id);
                              return next;
                            });
                            onRestoreProject?.(proj.id);
                          }}
                        >
                          Restore
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className={`projects-grid${focusClass}`}>
            {shown.map((col) => (
              <section key={col.key} className="project-col" aria-label={col.title}>
                <header className="project-col-head">
                  <h2 className="project-col-title">{col.title}</h2>
                  <div className="project-col-meta">
                    <span className="tabular">
                      {col.messageCount} {col.messageCount === 1 ? 'message' : 'messages'}
                    </span>
                    {col.bulletinCount > 0 && onOpenBulletins && (
                      <button
                        type="button"
                        className="project-col-link tabular"
                        onClick={() => onOpenBulletins(col.id)}
                      >
                        {col.bulletinCount}{' '}
                        {col.bulletinCount === 1 ? 'bulletin' : 'bulletins'}
                      </button>
                    )}
                    {col.canDismiss && col.id && (
                      <button
                        type="button"
                        className="project-col-link"
                        onClick={() => {
                          setLocalDismissedIds((prev) => new Set(prev).add(col.id!));
                          setFocusedProjects((prev) => prev.filter((k) => k !== col.id));
                          onDismissProject?.(col.id!);
                        }}
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                </header>
                <div className="project-col-body" data-project-scroll={col.key}>
                  {col.items.length === 0 ? (
                    <div className="empty">
                      <Art name="sessions" />
                      <p className="empty-note">No messages yet</p>
                    </div>
                  ) : (
                    col.items.map(renderItem)
                  )}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // --- Main / Compact Chat Transcript View ---
  const working = session.state === 'working' && !session.approval;
  const compacting = Boolean(session.compacting) && !session.done && !session.approval;
  const showWorking = working || compacting;
  const canForce = isNativePi(session) && Boolean(session.pluginControls?.canForceSend);
  const isEmpty =
    items.length === 0 && !stream && !showWorking && waitingGroups.length === 0;

  return (
    <div ref={scrollRef} className="messages" hidden={hidden}>
      <div className={`thread${compact ? ' thread-compact' : ''}`}>
        {earlierAvailable && onLoadEarlier && (
          <div className="load-earlier-wrap">
            <button type="button" className="ghost small" onClick={handleLoadEarlier}>
              Load earlier messages
            </button>
          </div>
        )}

        {isEmpty && (
          <div className="empty">
            <Art name="sessions" />
            <p className="empty-title">
              {session.isManager ? 'Ready when you are' : session.name}
            </p>
            <p className="empty-note">
              {session.isManager
                ? 'Ask your manager to inspect repos, dispatch workers, or review pull requests.'
                : 'Send a message to start working in this session.'}
            </p>
          </div>
        )}

        {items.map(renderItem)}

        {/* Live Stream Entry */}
        {stream && (
          <LiveStreamEntry
            session={session}
            stream={stream}
            callbacks={callbacks}
            compact={compact}
            hidden={hidden}
          />
        )}

        {/* Live Compaction or Rotating Serif ThinkingStatus (showWorking = working || compacting) */}
        {showWorking && (compacting || !stream) && (
          <ThinkingStatus compacting={compacting} hidden={hidden} />
        )}

        {/* Steering & Missing Pending Cards */}
        {waitingGroups.map((group, idx) => (
          <QueuedGroupCard
            key={String(group[0].id)}
            group={group}
            isFirstQueued={idx === firstQueuedIdx}
            canForce={canForce}
            onForceSend={onForceSend}
            onDismissPending={onDismissPending}
            onOpenImage={callbacks.onOpenImage}
          />
        ))}
      </div>

      {/* Legacy fallback when mounted without outer InlineCommentsProvider (portals to document.body) */}
      {!inlineCtx.hasProvider && !compact && onSaveInlineComment && (
        <InlineComments
          containerRef={scrollRef}
          inlineComments={inlineComments}
          onSaveComment={onSaveInlineComment}
        />
      )}
    </div>
  );
}
