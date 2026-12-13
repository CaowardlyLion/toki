import React, { useMemo, useRef, useState } from 'react';
import type {
  AgentSession,
  BtwAnswer,
  InlineComment,
  PendingMessage,
  ProjectItem,
  StreamDraft,
  ToolCallRecord,
  TranscriptMessage,
} from '../../shared/types.ts';
import { stripForEricMarker } from '../../shared/links.ts';
import { isNativePi } from '../../shared/sessionControls.ts';
import {
  extractConsoleSessionId,
  formatShortTime,
  groupChat,
  type ChatItem,
} from '../chatItems.ts';
import { toolLabel, toolSummary } from '../toolLabels.ts';
import { useSmoothScroll } from '../useSmoothScroll.ts';
import { useSmoothedStream } from '../useStreamReveal.ts';
import { usePresence } from '../usePresence.ts';
import {
  Badge,
  ForceSendDial,
  Icon,
  SteeringGears,
  ThinkingDial,
} from './Icons.tsx';
import { Markdown, type MarkdownCallbacks } from './Markdown.tsx';
import { ToolCall } from './ToolCall.tsx';
import { HtmlRenderer } from './HtmlRenderer.tsx';
import { InlineComments } from './InlineComments.tsx';
import './transcript.css';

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
  sessions: AgentSession[],
  opts: { sessionId?: string; text?: string; name?: string },
): AgentSession | undefined {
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
    if (only === 'read_file') {
      return running
        ? `Reading ${n} ${n === 1 ? 'file' : 'files'}`
        : `Read ${n} ${n === 1 ? 'file' : 'files'}`;
    }
    if (only === 'edit_file') {
      return running
        ? `Editing ${n} ${n === 1 ? 'file' : 'files'}`
        : `Edited ${n} ${n === 1 ? 'file' : 'files'}`;
    }
    if (only === 'write_file') {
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
    if (only === 'mux_list_sessions') {
      return 'Checked sessions';
    }
    return n === 1 ? `Used ${toolLabel(only)}` : `Ran ${n} ${toolLabel(only)} calls`;
  }

  return running
    ? `Running ${n} ${n === 1 ? 'tool' : 'tools'}`
    : `Checked ${n} ${n === 1 ? 'tool' : 'tools'}`;
}

function ThinkingRow({
  thinking,
  defaultOpen = false,
}: {
  thinking: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { mounted, closing } = usePresence(open);

  return (
    <div className="thinking-row">
      <button
        type="button"
        className={`editorial-toggle thinking-toggle${open ? ' open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="thinking-label">Thinking</span>
        <Icon name="chevron" size={13} className="row-chevron" />
      </button>
      {mounted && (
        <div className={`reveal${closing ? ' closing' : ''}`}>
          <div className="reveal-inner">
            <div className="thinking-body">{thinking}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ToolRunRow({
  tools,
  defaultOpen = false,
}: {
  tools: ToolCallRecord[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { mounted, closing } = usePresence(open);

  if (tools.length === 0) return null;

  const running = tools.some((t) => t.status === 'running');
  const hasError = tools.some((t) => t.status === 'error');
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
        {running && <Icon name="working" size={13} className="tool-call-status" />}
        <span className="tool-run-label">{label}</span>
        {summary && <span className="tool-run-summary">{summary}</span>}
        <Icon name="chevron" size={13} className="row-chevron" />
      </button>
      {mounted && (
        <div className={`reveal${closing ? ' closing' : ''}`}>
          <div className="reveal-inner">
            <div className="tool-run-list">
              {tools.map((t) => (
                <ToolCall key={t.id} tool={t} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FoldableRow({
  badgeId,
  badgeIsManager = false,
  label,
  preview,
  meta,
  title,
  failCount = 0,
  children,
}: {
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
    <div className="mini-row">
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
        <Icon name="chevron" size={13} className="row-chevron" />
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
}: {
  session: AgentSession;
  stream: StreamDraft;
  callbacks: MarkdownCallbacks;
  compact: boolean;
}) {
  const rawClean = useMemo(() => stripForEricMarker(stream.text).text, [stream.text]);
  const paced = useSmoothedStream(rawClean, !stream.done);
  const authorName = session.isManager ? 'Manager' : session.name;

  return (
    <div className="entry entry-assistant entry-with-margin">
      <div className="entry-content">
        <div className="entry-author-margin" title="Streaming…">
          <Badge id={session.id} isManager={session.isManager} size={compact ? 16 : 20} working />
          <span className="entry-author">{authorName}</span>
        </div>
        {stream.thinking && <ThinkingRow thinking={stream.thinking} />}
        {stream.tools && stream.tools.length > 0 && (
          <ToolRunRow tools={stream.tools} defaultOpen={stream.tools.some((t) => t.status === 'running')} />
        )}
        {paced ? (
          <div className="entry-prose-wrap">
            <div className="entry-prose">
              <Markdown text={paced} callbacks={callbacks} streaming />
            </div>
          </div>
        ) : (
          <div className="working-row">
            <ThinkingDial size={16} />
            <span>Drafting response…</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function MessageList({
  session,
  messages,
  stream,
  pending = [],
  btwAnswers = [],
  inlineComments = [],
  projects,
  foldUpdates = false,
  compact = false,
  earlierAvailable = false,
  onLoadEarlier,
  onForceSend,
  onDismissPending,
  onDismissBtw,
  onSaveInlineComment,
  callbacks,
  scrollRef: externalScrollRef,
}: {
  session: AgentSession;
  messages: TranscriptMessage[];
  stream?: StreamDraft;
  pending?: PendingMessage[];
  btwAnswers?: BtwAnswer[];
  inlineComments?: InlineComment[];
  projects?: ProjectItem[];
  foldUpdates?: boolean;
  compact?: boolean;
  earlierAvailable?: boolean;
  onLoadEarlier?: () => void;
  onForceSend?: () => void;
  onDismissPending?: (id: string) => void;
  onDismissBtw?: (id: string) => void;
  onSaveInlineComment?: (messageId: string, quote: string, comment: string) => void;
  callbacks: MarkdownCallbacks;
  scrollRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const internalRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = externalScrollRef ?? internalRef;
  const [forceTurns, setForceTurns] = useState(0);

  const items = useMemo(() => groupChat(messages, foldUpdates), [messages, foldUpdates]);

  const contentSignal =
    messages.length * 1000 +
    (stream?.text.length ?? 0) +
    pending.length * 100 +
    btwAnswers.reduce((acc, b) => acc + b.answer.length, 0);

  useSmoothScroll(scrollRef, `${session.id}:${compact ? 'c' : 'm'}`, contentSignal);

  const handleLoadEarlier = () => {
    const el = scrollRef.current;
    if (!el || !onLoadEarlier) return;
    const prevHeight = el.scrollHeight;
    const prevTop = el.scrollTop;
    onLoadEarlier();
    requestAnimationFrame(() => {
      const delta = el.scrollHeight - prevHeight;
      el.scrollTop = prevTop + delta;
    });
  };

  const renderMessageInner = (m: TranscriptMessage, insideFold = false) => {
    const isUser = m.role === 'user';
    const stripped = isUser ? m.text : stripForEricMarker(m.text).text;
    const shortTime = formatShortTime(m.at);

    if (insideFold) {
      return (
        <div key={m.id} className="mini-entry">
          <div className="mini-entry-head">
            <strong>{m.kind === 'console' ? 'Console wake' : m.author ?? m.role}</strong>
            <span className="tabular">{shortTime}</span>
          </div>
          {m.thinking && <ThinkingRow thinking={m.thinking} />}
          {m.tools && m.tools.length > 0 && <ToolRunRow tools={m.tools} />}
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
        <div key={m.id} className="entry entry-user" title={shortTime}>
          <div className="entry-content">
            <div className="entry-user-bubble">{m.text}</div>
            {m.images && m.images.length > 0 && (
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                {m.images.map((img) => (
                  <img
                    key={img.url}
                    src={img.url}
                    alt={img.name}
                    style={{
                      maxHeight: 120,
                      borderRadius: 8,
                      border: '1px solid var(--line)',
                      cursor: 'zoom-in',
                    }}
                    onClick={() => callbacks.onOpenImage?.(img.url, img.name)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }

    const authorName = m.author ?? (session.isManager ? 'Manager' : session.name);
    const projectLabel = m.project ? formatProjectLabel(m.project, projects) : null;

    return (
      <div
        key={m.id}
        className="entry entry-assistant entry-with-margin"
        data-find-scope="final"
        data-comment-message-id={m.id}
      >
        <div className="entry-content">
          <div className="entry-author-margin" title={shortTime}>
            <Badge
              id={m.authorSessionId ?? session.id}
              isManager={m.authorSessionId ? false : session.isManager}
              size={compact ? 16 : 20}
            />
            <span className="entry-author">{authorName}</span>
          </div>

          {m.thinking && <ThinkingRow thinking={m.thinking} />}
          {m.tools && m.tools.length > 0 && <ToolRunRow tools={m.tools} />}

          {(stripped || projectLabel) && (
            <div className="entry-prose-wrap">
              {projectLabel && (
                <span className="entry-project-tag entry-project-margin">{projectLabel}</span>
              )}
              {stripped && (
                <div className="entry-prose">
                  <Markdown text={stripped} callbacks={callbacks} />
                </div>
              )}
            </div>
          )}
          {m.htmlRender && <HtmlRenderer html={m.htmlRender} />}
        </div>
      </div>
    );
  };

  const renderItem = (item: ChatItem) => {
    if (item.kind === 'compaction') {
      return (
        <div key={item.id} className="compaction-divider" tabIndex={0}>
          <span>Context compacted</span>
          <span className="compaction-time">{formatShortTime(item.at)}</span>
        </div>
      );
    }

    if (item.kind === 'answer') {
      return (
        <div key={item.message.id} className="answer-row">
          <Icon name="check" size={14} />
          <div style={{ flex: 1, whiteSpace: 'pre-wrap' }}>{item.message.text}</div>
          <span className="entry-time">{formatShortTime(item.message.at)}</span>
        </div>
      );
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
          key={item.message.id}
          badgeId={worker?.id ?? label}
          badgeIsManager={Boolean(worker?.isManager)}
          label={label}
          preview={preview}
          title={formatShortTime(item.message.at)}
        >
          {renderMessageInner(item.message, true)}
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
            key={item.id}
            badgeId={session.id}
            badgeIsManager={session.isManager}
            label={session.isManager ? 'Manager' : session.name}
            preview={preview}
            meta={`${item.items.length} steps`}
            title={range}
            failCount={item.failCount}
          >
            {item.items.map((sub) => renderMessageInner(sub.message, true))}
          </FoldableRow>
        );
      }

      // Run of console/agent updates: list unique worker names cleanly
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
          key={item.id}
          badgeId={firstWorker?.id ?? workerNames[0] ?? item.id}
          badgeIsManager={Boolean(firstWorker?.isManager)}
          label={label}
          preview={preview}
          meta={multiWorker ? undefined : `${item.items.length} steps`}
          title={range}
          failCount={item.failCount}
        >
          {item.items.map((sub) => renderMessageInner(sub.message, true))}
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
      const stepCount = m.tools?.length ?? 0;

      return (
        <FoldableRow
          key={m.id}
          badgeId={isManagerMsg ? session.id : worker?.id ?? label}
          badgeIsManager={isManagerMsg ? Boolean(session.isManager) : Boolean(worker?.isManager)}
          label={label}
          preview={preview}
          meta={stepCount > 0 ? `${stepCount} ${stepCount === 1 ? 'step' : 'steps'}` : undefined}
          title={formatShortTime(m.at)}
        >
          {renderMessageInner(m, true)}
        </FoldableRow>
      );
    }

    return renderMessageInner(item.message, false);
  };

  const sessionPending = pending.filter((p) => p.sessionId === session.id);
  const canForce = isNativePi(session) && Boolean(session.pluginControls?.canForceSend);

  return (
    <div ref={scrollRef} className="messages">
      <div className={`thread${compact ? ' thread-compact' : ''}`}>
        {earlierAvailable && onLoadEarlier && (
          <div className="load-earlier-wrap">
            <button type="button" className="ghost small" onClick={handleLoadEarlier}>
              Load earlier messages
            </button>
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
          />
        )}

        {/* Live Compaction or Working Indicator */}
        {!stream && session.compacting && !session.done && !session.approval && (
          <div className="working-row">
            <ThinkingDial size={16} />
            <span>Compacting context</span>
          </div>
        )}

        {!stream && !session.compacting && session.state === 'working' && (
          <div className="working-row">
            <ThinkingDial size={16} />
            <span>{session.stepText || 'Working…'}</span>
          </div>
        )}

        {/* Steering / Queued Pending Cards */}
        {sessionPending.map((p, idx) => (
          <div key={p.id} className={`steering-card fresh${p.status === 'missing' ? ' missing' : ''}`}>
            <div className="steering-card-bg">
              <SteeringGears turns={forceTurns} />
            </div>
            <div className="steering-card-head">
              <span className="section-label" style={{ color: 'var(--accent-text)' }}>
                {p.status === 'missing' ? 'Queued message unmatched' : 'Steering — queued for next step'}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {p.status === 'queued' && idx === 0 && canForce && onForceSend && (
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => {
                      setForceTurns((t) => t + 1);
                      onForceSend();
                    }}
                  >
                    <ForceSendDial turns={forceTurns} />
                    Force send
                  </button>
                )}
                {p.status === 'missing' && onDismissPending && (
                  <button type="button" className="ghost small" onClick={() => onDismissPending(p.id)}>
                    Dismiss
                  </button>
                )}
              </div>
            </div>
            <div className="steering-card-body">{p.text}</div>
          </div>
        ))}

        {/* /btw Side Answer Cards */}
        {!compact &&
          btwAnswers.map((b) => (
            <div key={b.id} className="btw-card">
              <div className="btw-card-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="btw-badge">/btw</span>
                  <strong style={{ fontSize: 13.5 }}>{b.question}</strong>
                </div>
                {onDismissBtw && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onDismissBtw(b.id)}
                    aria-label="Dismiss side answer"
                  >
                    <Icon name="close" size={14} />
                  </button>
                )}
              </div>
              <div style={{ fontSize: 14, color: 'var(--ink-2)' }}>
                {b.answer || <span style={{ color: 'var(--muted)' }}>Thinking in isolated Pi process…</span>}
              </div>
            </div>
          ))}
      </div>

      {!compact && onSaveInlineComment && (
        <InlineComments
          containerRef={scrollRef}
          inlineComments={inlineComments}
          onSaveComment={onSaveInlineComment}
        />
      )}
    </div>
  );
}
