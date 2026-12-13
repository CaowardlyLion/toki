import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AgentSession,
  ConsoleState,
  InlineComment,
  TranscriptMessage,
} from '../shared/types.ts';
import { stripForEricMarker, type FileLocMatch } from '../shared/links.ts';
import { formatCodeHash, parseCodeHash, type CodeRoute } from '../shared/code.ts';
import { tokiClient, type ToastItem } from './api.ts';
import { installScrollActivity } from './scrollActivity.ts';
import {
  loadNotificationPrefs,
  saveNotificationPrefs,
  type NotificationPrefs,
} from './notifications.ts';
import { useNotifications } from './useNotifications.ts';
import { usePresence } from './usePresence.ts';
import { useSmoothScroll } from './useSmoothScroll.ts';
import { extractConsoleSessionId, formatShortTime, groupChat, type ChatItem } from './chatItems.ts';
import { Art, Badge, Icon } from './components/Icons.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { MessageList, ToolRunRow } from './components/MessageList.tsx';
import { Composer } from './components/Composer.tsx';
import { ThreadFind } from './components/ThreadFind.tsx';
import { ApprovalNotice } from './components/ApprovalNotice.tsx';
import { Bulletins } from './components/Bulletins.tsx';
import { Questions } from './components/Questions.tsx';
import { PrPanel } from './components/PrPanel.tsx';
import { NotificationBell } from './components/NotificationBell.tsx';
import { ManagerControls } from './components/ManagerControls.tsx';
import { ManagerHandoffStrip } from './components/ManagerHandoff.tsx';
import { AnchoredDropdown } from './components/AnchoredDropdown.tsx';
import { RunningProcesses } from './components/RunningProcesses.tsx';
import { SpawnDialog } from './components/SpawnDialog.tsx';
import { BdocsPanel } from './components/BdocsPanel.tsx';
import { FilePanel } from './components/FilePanel.tsx';
import { CodeView } from './components/CodeView.tsx';
import { CodeSearch, type CodeSearchMode } from './components/CodeSearch.tsx';
import { ImageViewer } from './components/ImageViewer.tsx';
import { ModelSelect } from './components/ModelSelect.tsx';
import { StateDot, stateLabel } from './components/StateDot.tsx';
import { Markdown, type MarkdownCallbacks } from './components/Markdown.tsx';
import './components/chat.css';

type CenterView = 'chat' | 'bulletins' | 'projects';

function useLiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function getTimeZoneAbbr(d: Date): string {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' })
      .formatToParts(d)
      .find((p) => p.type === 'timeZoneName');
    return part?.value || 'EST';
  } catch {
    return 'EST';
  }
}

function formatMeetingPrefix(startIso: string, now: Date): string {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return 'NEXT MEETING';
  const sameDay =
    start.getFullYear() === now.getFullYear() &&
    start.getMonth() === now.getMonth() &&
    start.getDate() === now.getDate();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow =
    start.getFullYear() === tomorrow.getFullYear() &&
    start.getMonth() === tomorrow.getMonth() &&
    start.getDate() === tomorrow.getDate();

  const dayLabel = sameDay
    ? 'TODAY'
    : isTomorrow
      ? 'TOMORROW'
      : start.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  const timeLabel = start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `NEXT MEETING, ${dayLabel}, ${timeLabel}`;
}

function managerStatusIcon(session: AgentSession) {
  if (session.state === 'needs_attention' && session.attentionReason === 'prompt') return 'approval' as const;
  if (session.state === 'needs_attention') return 'needs' as const;
  if (session.state === 'working' || session.compacting) return 'working' as const;
  if (session.state === 'error') return 'error' as const;
  if (session.done || session.state === 'done') return 'done' as const;
  return 'idle' as const;
}

function ProjectFoldRow({
  badgeId,
  badgeIsManager = false,
  label,
  preview,
  meta,
  children,
}: {
  badgeId: string;
  badgeIsManager?: boolean;
  label: string;
  preview: string;
  meta?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="proj-mini-row">
      <button
        type="button"
        className={`proj-mini-head${open ? ' open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <Badge id={badgeId} isManager={badgeIsManager} size={16} />
        <span className="proj-mini-label">{label}</span>
        <span className="proj-mini-preview">{preview}</span>
        {meta && <span className="proj-mini-meta tabular">{meta}</span>}
        <Icon name="chevron" size={12} className="proj-mini-chevron" />
      </button>
      {open && <div className="proj-mini-body">{children}</div>}
    </div>
  );
}

function ProjectColumn({
  colKey,
  title,
  messages,
  bulletinCount,
  canDismiss,
  managerSession,
  callbacks,
  onOpenBulletins,
  onDismissProject,
}: {
  colKey: string;
  title: string;
  messages: TranscriptMessage[];
  bulletinCount: number;
  canDismiss: boolean;
  managerSession: AgentSession;
  callbacks: MarkdownCallbacks;
  onOpenBulletins: () => void;
  onDismissProject?: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const items = useMemo(() => groupChat(messages, true), [messages]);
  useSmoothScroll(scrollRef, `project-col:${colKey}`, messages.length);

  const renderColItem = (item: ChatItem) => {
    if (item.kind === 'compaction') {
      return (
        <div key={item.id} className="compaction-divider">
          <span>Context compacted</span>
        </div>
      );
    }
    if (item.kind === 'answer') {
      return (
        <div key={item.message.id} className="proj-entry-prose" style={{ fontSize: 12.5, color: 'var(--accent-text)' }}>
          {item.message.text}
        </div>
      );
    }
    if (item.kind === 'update') {
      const workerId = extractConsoleSessionId(item.message.text) ?? item.workerName ?? 'console';
      return (
        <ProjectFoldRow
          key={item.message.id}
          badgeId={workerId}
          label={item.workerName ?? 'Console'}
          preview={item.message.text.replace(/^\[Console\]\s*/, '').replace(/\*\*/g, '')}
        >
          <Markdown text={item.message.text} callbacks={callbacks} />
        </ProjectFoldRow>
      );
    }
    if (item.kind === 'run') {
      return (
        <ProjectFoldRow
          key={item.id}
          badgeId={managerSession.id}
          badgeIsManager
          label="Manager"
          preview={item.preview}
          meta={`${item.items.length} steps`}
        >
          {item.items.map((sub) => (
            <div key={sub.message.id} style={{ marginBottom: 8 }}>
              <Markdown text={stripForEricMarker(sub.message.text).text} callbacks={callbacks} />
            </div>
          ))}
        </ProjectFoldRow>
      );
    }
    if (item.foldable) {
      return (
        <ProjectFoldRow
          key={item.message.id}
          badgeId={managerSession.id}
          badgeIsManager
          label={item.message.author ?? 'Manager'}
          preview={stripForEricMarker(item.message.text).text.slice(0, 90)}
        >
          <Markdown text={stripForEricMarker(item.message.text).text} callbacks={callbacks} />
        </ProjectFoldRow>
      );
    }

    const m = item.message;
    const isUser = m.role === 'user';
    const body = isUser ? m.text : stripForEricMarker(m.text).text;

    return (
      <div key={m.id} className={`proj-entry${isUser ? ' is-user' : ''}`}>
        {!isUser && (
          <div className="proj-entry-head">
            <Badge id={managerSession.id} isManager size={16} />
            <span className="proj-entry-author">{m.author ?? 'Manager'}</span>
            <span className="proj-entry-time tabular">{formatShortTime(m.at)}</span>
          </div>
        )}
        {!isUser && m.thinking && (
          <details className="proj-thinking">
            <summary>Thinking</summary>
            <div className="proj-thinking-body">{m.thinking}</div>
          </details>
        )}
        {!isUser && m.tools && m.tools.length > 0 && <ToolRunRow tools={m.tools} />}
        <div className={`proj-entry-prose${isUser ? ' proj-user-text' : ''}`}>
          <Markdown text={body} callbacks={callbacks} />
        </div>
      </div>
    );
  };

  return (
    <section className="project-col" aria-label={title}>
      <header className="project-col-head">
        <h2 className="project-col-title">{title}</h2>
        <div className="project-col-meta">
          <span className="tabular">
            {messages.length} {messages.length === 1 ? 'message' : 'messages'}
          </span>
          {bulletinCount > 0 && (
            <button type="button" className="project-col-link tabular" onClick={onOpenBulletins}>
              {bulletinCount} {bulletinCount === 1 ? 'bulletin' : 'bulletins'}
            </button>
          )}
          {canDismiss && onDismissProject && (
            <button type="button" className="project-col-link" onClick={onDismissProject}>
              Dismiss
            </button>
          )}
        </div>
      </header>
      <div ref={scrollRef} className="project-col-body">
        {items.length === 0 ? (
          <div className="dropdown-empty" style={{ padding: '32px 12px' }}>
            No messages yet
          </div>
        ) : (
          items.map(renderColItem)
        )}
      </div>
    </section>
  );
}

function AgentSidePanel({
  session,
  state,
  callbacks,
  onClose,
}: {
  session: ConsoleState['sessions'][number] | null;
  state: ConsoleState;
  callbacks: MarkdownCallbacks;
  onClose: () => void;
}) {
  const { mounted, closing } = usePresence(Boolean(session));
  if (!mounted || !session) return null;

  return (
    <aside className={`agent-panel${closing ? ' closing' : ''}`} aria-label={`Worker session ${session.name}`}>
      <div className="panel-head">
        <div className="panel-head-left">
          <Badge id={session.id} size={20} working={session.state === 'working'} />
          <span className="panel-head-title">{session.name}</span>
          <StateDot session={session} />
        </div>
        <div className="panel-head-actions">
          <button
            type="button"
            className={`icon-btn${session.supervised ? ' active' : ''}`}
            title={session.supervised ? 'Supervised (click to unsupervise)' : 'Unsupervised (click to supervise)'}
            onClick={() => tokiClient.toggleSupervise(session.id)}
          >
            <Icon name={session.supervised ? 'supervised' : 'unsupervised'} size={15} />
          </button>
          <button
            type="button"
            className={`icon-btn${session.done ? ' active' : ''}`}
            title={session.done ? 'Mark active' : 'Mark done'}
            onClick={() => tokiClient.setDone(session.id, !session.done)}
          >
            <Icon name="done" size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={session.archived ? 'Restore session' : 'Archive session'}
            onClick={() => tokiClient.setArchived(session.id, !session.archived)}
          >
            <Icon name={session.archived ? 'restore' : 'archive'} size={15} />
          </button>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close worker panel">
            <Icon name="close" size={15} />
          </button>
        </div>
      </div>

      <div className="panel-meta-strip">
        <span style={{ fontFamily: 'var(--mono)' }}>
          {session.repoName}
          {session.branch ? ` · ${session.branch}` : ''}
        </span>
        <div style={{ width: 196 }}>
          <ModelSelect
            value={session.model}
            disabled={session.state === 'working'}
            onChange={(m) => tokiClient.setSessionModel(session.id, m)}
          />
        </div>
      </div>

      {session.approval && (
        <div style={{ padding: '10px 14px 0' }}>
          <ApprovalNotice session={session} />
        </div>
      )}

      <MessageList
        session={session}
        messages={state.transcripts[session.id] ?? []}
        stream={state.streams[session.id]}
        pending={state.pending}
        foldUpdates={false}
        compact
        onForceSend={() => tokiClient.forceSend(session.id)}
        onDismissPending={(id) => tokiClient.dismissPending(id)}
        callbacks={callbacks}
      />

      <div style={{ padding: '8px 14px 14px', borderTop: '1px solid var(--line)' }}>
        <Composer
          session={session}
          skills={state.skills}
          compact
          onChangeModel={(m) => tokiClient.setSessionModel(session.id, m)}
          onSend={(text, images) => tokiClient.sendMessage(session.id, text, images)}
          onInterrupt={() => tokiClient.interruptSession(session.id)}
        />
      </div>
    </aside>
  );
}

export function App() {
  const [state, setState] = useState<ConsoleState>(() => tokiClient.getState());
  const [centerView, setCenterView] = useState<CenterView>('chat');
  const [selectedBulletinId, setSelectedBulletinId] = useState<string | null>(
    () => state.bulletins.find((b) => b.status === 'active')?.id ?? null,
  );
  const [codeRoute, setCodeRoute] = useState<CodeRoute>(() => parseCodeHash(window.location.hash));

  // Projects view filter & dismissed state
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [dismissedProjectIds, setDismissedProjectIds] = useState<Set<string>>(
    () => new Set(['Legacy Table Cleanup']),
  );
  const [dismissedProjectsExpanded, setDismissedProjectsExpanded] = useState(false);

  // Mutually exclusive side panels
  const [openAgentId, setOpenAgentId] = useState<string | null>(null);
  const [openBdocSlug, setOpenBdocSlug] = useState<string | null>(null);
  const [openFileLoc, setOpenFileLoc] = useState<FileLocMatch | null>(null);

  // Anchored dropdowns & overlays
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [prsOpen, setPrsOpen] = useState(false);
  const [notifsOpen, setNotifsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [procsOpen, setProcsOpen] = useState(false);
  const [spawnOpen, setSpawnOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [codeSearch, setCodeSearch] = useState<{ open: boolean; mode: CodeSearchMode }>({
    open: false,
    mode: 'grep',
  });
  const [viewerImage, setViewerImage] = useState<{ src: string; alt?: string } | null>(null);

  // Inline comments & composer prefill
  const [inlineComments, setInlineComments] = useState<InlineComment[]>([]);
  const [composerFocusTick, setComposerFocusTick] = useState(0);
  const [composerPrefill, setComposerPrefill] = useState<string | null>(null);

  // Notifications, Toasts, Row sweeps
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() => loadNotificationPrefs());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [sweepingIds, setSweepingIds] = useState<Set<string>>(new Set());

  // Refs for anchors & shortcuts
  const sidebarSearchRef = useRef<HTMLInputElement | null>(null);
  const managerMessagesRef = useRef<HTMLDivElement | null>(null);
  const projectsOuterRef = useRef<HTMLDivElement | null>(null);
  const qBtnRef = useRef<HTMLButtonElement | null>(null);
  const prBtnRef = useRef<HTMLButtonElement | null>(null);
  const procBtnRef = useRef<HTMLButtonElement | null>(null);
  const notifBtnRef = useRef<HTMLButtonElement | null>(null);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);
  const handoffBtnRef = useRef<HTMLButtonElement | null>(null);

  const now = useLiveClock();

  // Batched desktop/sound notifications + unfocused (N) Toki title badge
  useNotifications(state, notifPrefs);

  // Snap outer Projects container to top on entry
  useEffect(() => {
    if (centerView === 'projects' && projectsOuterRef.current) {
      projectsOuterRef.current.scrollTop = 0;
    }
  }, [centerView, projectFilter]);

  // Subscribe to mock client & install scrollbar activity tracker
  useEffect(() => {
    const unsubState = tokiClient.subscribe(setState);
    const unsubToast = tokiClient.onToast((t) => {
      setToasts((prev) => [...prev, t]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== t.id));
      }, 3600);
    });
    const unsubSweep = tokiClient.onRowSweep((sid) => {
      setSweepingIds((prev) => new Set(prev).add(sid));
      window.setTimeout(() => {
        setSweepingIds((prev) => {
          const next = new Set(prev);
          next.delete(sid);
          return next;
        });
      }, 960);
    });
    const unsubScroll = installScrollActivity();
    return () => {
      unsubState();
      unsubToast();
      unsubSweep();
      unsubScroll();
    };
  }, []);

  // Hash routing for #code
  useEffect(() => {
    const onHash = () => setCodeRoute(parseCodeHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigateCode = useCallback((repoId?: string, path?: string, line?: number) => {
    window.location.hash = formatCodeHash(repoId, path, line);
  }, []);

  const exitCode = useCallback(() => {
    if (window.location.hash.startsWith('#code')) {
      window.history.pushState(null, '', window.location.pathname + window.location.search);
      setCodeRoute({ active: false });
    }
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();

      if (k === 'k') {
        e.preventDefault();
        sidebarSearchRef.current?.focus();
        sidebarSearchRef.current?.select();
      } else if (k === 'f' && e.shiftKey) {
        e.preventDefault();
        setCodeSearch({ open: true, mode: 'grep' });
      } else if (k === 'p' && !e.shiftKey) {
        e.preventDefault();
        setCodeSearch({ open: true, mode: 'files' });
      } else if (k === 'f' && !e.shiftKey && !codeRoute.active && centerView === 'chat') {
        e.preventDefault();
        setFindOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [codeRoute.active, centerView]);

  // Mutual exclusion panel openers
  const openWorkerPanel = useCallback((sessionId: string) => {
    if (sessionId === state.managerId) {
      setOpenAgentId(null);
      setCenterView('chat');
      exitCode();
      return;
    }
    setOpenBdocSlug(null);
    setOpenFileLoc(null);
    setOpenAgentId((cur) => (cur === sessionId ? null : sessionId));
  }, [state.managerId, exitCode]);

  const openBdocPanel = useCallback((slug: string) => {
    setOpenAgentId(null);
    setOpenFileLoc(null);
    setOpenBdocSlug(slug);
  }, []);

  const openFilePanel = useCallback((loc: FileLocMatch) => {
    setOpenAgentId(null);
    setOpenBdocSlug(null);
    setOpenFileLoc(loc);
  }, []);

  const closeAllDropdowns = () => {
    setQuestionsOpen(false);
    setPrsOpen(false);
    setNotifsOpen(false);
    setSettingsOpen(false);
    setHandoffOpen(false);
    setProcsOpen(false);
  };

  const managerSession =
    state.sessions.find((s) => s.id === state.managerId) ?? state.sessions[0];
  const openWorkerSession = openAgentId
    ? state.sessions.find((s) => s.id === openAgentId) ?? null
    : null;
  const openBdoc = openBdocSlug ? state.bdocs[openBdocSlug] ?? null : null;

  const openQuestionsCount = state.questions.filter((q) => q.status === 'open').length;
  const activeBulletinsCount = state.bulletins.filter(
    (b) => b.status === 'active' && b.state !== 'done',
  ).length;
  const activePrsCount = state.prs.filter(
    (p) => !p.dismissed && p.state !== 'MERGED' && p.state !== 'CLOSED',
  ).length;
  const approvalWorker = state.sessions.find((s) => !s.archived && Boolean(s.approval));

  const markdownCallbacks = useMemo<MarkdownCallbacks>(
    () => ({
      sessions: state.sessions,
      prs: state.prs,
      onOpenSession: openWorkerPanel,
      onOpenFile: openFilePanel,
      onOpenBdoc: openBdocPanel,
      onOpenQuestions: () => {
        closeAllDropdowns();
        setQuestionsOpen(true);
      },
      onOpenBulletin: (id) => {
        if (id) setSelectedBulletinId(id);
        exitCode();
        setCenterView('bulletins');
      },
      onOpenImage: (src, alt) => setViewerImage({ src, alt }),
    }),
    [state.sessions, state.prs, openWorkerPanel, openFilePanel, openBdocPanel, exitCode],
  );

  // Format header clock, date, timezone & upcoming meeting
  const timeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const longDate = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const shortDate = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const tzAbbr = getTimeZoneAbbr(now);

  const leftPaintTop =
    state.handoff.active && findOpen
      ? '132px'
      : state.handoff.active
        ? '80px'
        : findOpen
          ? '68px'
          : '0px';

  // Active & dismissed projects for Projects view
  const activeProjects = useMemo(
    () => state.projects.filter((p) => !dismissedProjectIds.has(p.id)),
    [state.projects, dismissedProjectIds],
  );
  const dismissedProjects = useMemo(
    () => state.projects.filter((p) => dismissedProjectIds.has(p.id)),
    [state.projects, dismissedProjectIds],
  );

  const managerTranscript = state.transcripts[state.managerId] ?? [];

  const projectColumns = useMemo(() => {
    const activeIdSet = new Set(activeProjects.flatMap((p) => [p.id, p.title]));
    const cols: Array<{
      key: string;
      id?: string;
      title: string;
      messages: TranscriptMessage[];
      bulletinCount: number;
      canDismiss: boolean;
    }> = [];

    for (const p of activeProjects) {
      const msgs = managerTranscript.filter(
        (m) => m.kind !== 'compaction' && (m.project === p.id || m.project === p.title),
      );
      const bCount = state.bulletins.filter(
        (b) => b.status === 'active' && b.state !== 'done' && (b.project === p.id || b.project === p.title),
      ).length;
      cols.push({
        key: p.id,
        id: p.id,
        title: p.title,
        messages: msgs,
        bulletinCount: bCount,
        canDismiss: true,
      });
    }

    const otherMsgs = managerTranscript.filter(
      (m) => m.kind !== 'compaction' && (!m.project || !activeIdSet.has(m.project)),
    );
    cols.push({
      key: '__other__',
      title: 'Other',
      messages: otherMsgs,
      bulletinCount: 0,
      canDismiss: false,
    });

    if (projectFilter === 'all') return cols;
    return cols.filter((c) => c.key === projectFilter);
  }, [activeProjects, managerTranscript, state.bulletins, projectFilter]);

  return (
    <div className="app">
      <div className="body">
        <Sidebar
          sessions={state.sessions}
          selectedId={openAgentId ?? state.managerId}
          usage={state.usage}
          sweepingIds={sweepingIds}
          searchInputRef={sidebarSearchRef}
          onSelectSession={openWorkerPanel}
          onOpenSpawn={() => setSpawnOpen(true)}
          onArchiveSession={(id, arch) => tokiClient.setArchived(id, arch)}
          onMarkDone={(id, done) => tokiClient.setDone(id, done)}
          onArchiveAllDone={() => tokiClient.archiveAllDone()}
          onBrandClick={() => {
            setOpenAgentId(null);
            setCenterView('chat');
            exitCode();
          }}
        />

        <AgentSidePanel
          session={openWorkerSession}
          state={state}
          callbacks={markdownCallbacks}
          onClose={() => setOpenAgentId(null)}
        />

        <main className="main">
          {codeRoute.active ? (
            <CodeView
              repos={state.repos}
              route={codeRoute}
              onNavigate={navigateCode}
              onOpenSearch={(mode) => setCodeSearch({ open: true, mode })}
              onExit={exitCode}
            />
          ) : (
            <div className="chat">
              {/* 96px Editorial Clock / Date+TZ / Unboxed Meeting / Stacked Open Questions Header */}
              <header className="chat-head">
                <img src="/watercolor-chat-head.svg" alt="" className="wc-chat-head" aria-hidden="true" />
                <Art variant="chat" />

                <div className="chat-head-left">
                  <div className="chat-clock">
                    <span className="chat-time">{timeStr}</span>
                    <div className="chat-date">
                      <span className="chat-date-line">
                        <span className="chat-date-long">{longDate}</span>
                        <span className="chat-date-short">{shortDate}</span>
                      </span>
                      <span className="chat-tz">{tzAbbr}</span>
                    </div>
                  </div>

                  {state.nextMeeting && (
                    <div className="chat-meeting" title={`Upcoming: ${state.nextMeeting.title}`}>
                      <span className="chat-meeting-meta">
                        {formatMeetingPrefix(state.nextMeeting.startAt, now)}
                      </span>
                      <span className="chat-meeting-row">
                        <span className="chat-meeting-title">{state.nextMeeting.title}</span>
                        {state.nextMeeting.url ? (
                          <a
                            href={state.nextMeeting.url}
                            target="_blank"
                            rel="noreferrer"
                            className="chat-meeting-join"
                          >
                            Join
                          </a>
                        ) : (
                          <button
                            type="button"
                            className="chat-meeting-join"
                            onClick={() => tokiClient.emitToast(`Opening ${state.nextMeeting?.title}`)}
                          >
                            Join
                          </button>
                        )}
                      </span>
                    </div>
                  )}
                </div>

                <div className="chat-head-right">
                  <button
                    ref={qBtnRef}
                    type="button"
                    className={`chat-q-trigger${openQuestionsCount > 0 ? ' has-open' : ''}${questionsOpen ? ' active' : ''}`}
                    onClick={() => {
                      const next = !questionsOpen;
                      closeAllDropdowns();
                      setQuestionsOpen(next);
                    }}
                    aria-label={`${openQuestionsCount} open questions`}
                  >
                    <span className="chat-q-num tabular">{openQuestionsCount}</span>
                    <span className="chat-q-label">OPEN QUESTIONS</span>
                  </button>
                </div>
              </header>

              {/* 44px Sub-bar: Left = Manager status + Hand off; Right = Projects, Bulletins, PRs, Bell */}
              <div className="chat-subbar">
                <div className="subbar-left">
                  <button
                    ref={settingsBtnRef}
                    type="button"
                    className={`subbar-action${settingsOpen ? ' active' : ''}`}
                    title="Manager status & settings"
                    onClick={() => {
                      const next = !settingsOpen;
                      closeAllDropdowns();
                      setSettingsOpen(next);
                    }}
                  >
                    <Icon name={managerStatusIcon(managerSession)} size={14} />
                    <span>{stateLabel(managerSession)}</span>
                  </button>

                  <button
                    ref={handoffBtnRef}
                    type="button"
                    className={`subbar-action subbar-handoff${handoffOpen || state.handoff.active ? ' active' : ''}`}
                    onClick={() => {
                      const next = !handoffOpen;
                      closeAllDropdowns();
                      setHandoffOpen(next);
                    }}
                  >
                    <span>Hand off</span>
                  </button>
                </div>

                <div className="subbar-right">
                  <button
                    type="button"
                    className={`subbar-action${centerView === 'projects' ? ' active' : ''}`}
                    onClick={() =>
                      setCenterView((v) => (v === 'projects' ? 'chat' : 'projects'))
                    }
                  >
                    <Icon name="project" size={13} />
                    <span>Projects</span>
                  </button>

                  <button
                    type="button"
                    className={`subbar-action${centerView === 'bulletins' ? ' active' : ''}`}
                    onClick={() =>
                      setCenterView((v) => (v === 'bulletins' ? 'chat' : 'bulletins'))
                    }
                  >
                    <Icon name="bulletin" size={13} />
                    <span>
                      Bulletins{activeBulletinsCount > 0 ? ` (${activeBulletinsCount})` : ''}
                    </span>
                  </button>

                  <button
                    ref={prBtnRef}
                    type="button"
                    className={`subbar-action${prsOpen ? ' active' : ''}`}
                    onClick={() => {
                      const next = !prsOpen;
                      closeAllDropdowns();
                      setPrsOpen(next);
                    }}
                  >
                    <Icon name="pr" size={13} />
                    <span className="tabular">
                      {activePrsCount} pull {activePrsCount === 1 ? 'request' : 'requests'}
                    </span>
                  </button>

                  <button
                    ref={notifBtnRef}
                    type="button"
                    className={`icon-btn subbar-icon-btn${notifsOpen ? ' active' : ''}`}
                    title="Notifications"
                    aria-label="Notifications"
                    onClick={() => {
                      const next = !notifsOpen;
                      closeAllDropdowns();
                      setNotifsOpen(next);
                    }}
                  >
                    <Icon name="bell" size={14} />
                  </button>
                </div>
              </div>

              <ManagerHandoffStrip
                handoff={state.handoff}
                onDismiss={() => tokiClient.dismissHandoff()}
              />

              {centerView === 'chat' && (
                <ThreadFind
                  open={findOpen}
                  containerRef={managerMessagesRef}
                  onClose={() => setFindOpen(false)}
                />
              )}

              {/* Main Workspace Content + Persistent Bottom Composer (single stage so margin art never clips at composer) */}
              <div
                className="chat-workspace"
                style={{ ['--left-paint-top' as string]: leftPaintTop }}
              >
                {centerView === 'chat' && (
                  <>
                    <img src="/watercolor-chat-left.svg" alt="" className="wc-chat-left" aria-hidden="true" />
                    <img src="/watercolor-bottom-right.svg" alt="" className="wc-bottom-right" aria-hidden="true" />
                    <Art variant="margin-left" />
                    <Art variant="margin-right" />
                  </>
                )}
                {centerView === 'bulletins' && <Art variant="bulletins-margin" />}

                {centerView === 'bulletins' ? (
                <Bulletins
                  bulletins={state.bulletins}
                  projects={state.projects}
                  questions={state.questions}
                  selectedId={selectedBulletinId}
                  onSelect={setSelectedBulletinId}
                  onReply={(id, text) => {
                    tokiClient.replyToBulletin(id, text);
                    setCenterView('chat');
                  }}
                  onDismiss={(id, d) => tokiClient.dismissBulletin(id, d)}
                  onAnswerQuestionGroup={(gk, ans) => tokiClient.answerQuestionGroup(gk, ans)}
                  onDismissQuestion={(key) => tokiClient.dismissQuestion(key)}
                  onClose={() => setCenterView('chat')}
                  callbacks={markdownCallbacks}
                />
              ) : centerView === 'projects' ? (
                <div ref={projectsOuterRef} className="projects-screen">
                  <div className="projects-filter-bar">
                    <div className="projects-filter-row" role="tablist" aria-label="Filter projects">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={projectFilter === 'all'}
                        className={`projects-filter-btn${projectFilter === 'all' ? ' active' : ''}`}
                        onClick={() => setProjectFilter('all')}
                      >
                        All projects
                      </button>
                      {activeProjects.map((proj) => (
                        <button
                          key={proj.id}
                          type="button"
                          role="tab"
                          aria-selected={projectFilter === proj.id}
                          className={`projects-filter-btn${projectFilter === proj.id ? ' active' : ''}`}
                          onClick={() => setProjectFilter(proj.id)}
                        >
                          {proj.title}
                        </button>
                      ))}
                      <button
                        type="button"
                        role="tab"
                        aria-selected={projectFilter === '__other__'}
                        className={`projects-filter-btn${projectFilter === '__other__' ? ' active' : ''}`}
                        onClick={() => setProjectFilter('__other__')}
                      >
                        Other
                      </button>
                    </div>

                    {dismissedProjects.length > 0 && (
                      <div className="projects-dismissed-bar">
                        <button
                          type="button"
                          className="projects-dismissed-toggle"
                          aria-expanded={dismissedProjectsExpanded}
                          onClick={() => setDismissedProjectsExpanded((v) => !v)}
                        >
                          <span className={`projects-dismissed-caret${dismissedProjectsExpanded ? ' open' : ''}`}>
                            ▸
                          </span>
                          <span>Dismissed projects ({dismissedProjects.length})</span>
                        </button>
                        {dismissedProjectsExpanded && (
                          <div className="projects-dismissed-list">
                            {dismissedProjects.map((proj) => (
                              <span key={proj.id} className="projects-dismissed-item">
                                <span>{proj.title}</span>
                                <button
                                  type="button"
                                  className="project-col-link"
                                  onClick={() =>
                                    setDismissedProjectIds((prev) => {
                                      const next = new Set(prev);
                                      next.delete(proj.id);
                                      return next;
                                    })
                                  }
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

                  <div className="projects-columns-wrap">
                    <div
                      className={`projects-columns${projectColumns.length === 1 ? ' single-col' : ''}`}
                    >
                      {projectColumns.map((col) => (
                        <ProjectColumn
                          key={col.key}
                          colKey={col.key}
                          title={col.title}
                          messages={col.messages}
                          bulletinCount={col.bulletinCount}
                          canDismiss={col.canDismiss}
                          managerSession={managerSession}
                          callbacks={markdownCallbacks}
                          onOpenBulletins={() => setCenterView('bulletins')}
                          onDismissProject={
                            col.id
                              ? () => {
                                  setDismissedProjectIds((prev) => new Set(prev).add(col.id!));
                                  if (projectFilter === col.id) setProjectFilter('all');
                                }
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="chat-stage">
                  <MessageList
                    session={managerSession}
                    messages={managerTranscript}
                    stream={state.streams[state.managerId]}
                    pending={state.pending}
                    btwAnswers={state.btwAnswers}
                    inlineComments={inlineComments}
                    projects={state.projects}
                    foldUpdates
                    earlierAvailable={Boolean(state.earlierAvailable[state.managerId])}
                    onLoadEarlier={() => tokiClient.loadEarlier(state.managerId)}
                    onForceSend={() => tokiClient.forceSend(state.managerId)}
                    onDismissPending={(id) => tokiClient.dismissPending(id)}
                    onDismissBtw={(id) => tokiClient.dismissBtw(id)}
                    onSaveInlineComment={(messageId, quote, comment) => {
                      setInlineComments((prev) => [
                        ...prev,
                        { id: `ic-${Date.now()}`, messageId, quote, comment },
                      ]);
                      setComposerFocusTick((n) => n + 1);
                    }}
                    callbacks={markdownCallbacks}
                    scrollRef={managerMessagesRef}
                  />
                </div>
              )}

              {/* Approval Banner & Persistent Bottom Manager Composer across Chat, Bulletins & Projects */}
              {approvalWorker && centerView === 'chat' && (
                <ApprovalNotice
                  session={approvalWorker}
                  onOpenSession={openWorkerPanel}
                />
              )}

              <div className="chat-composer-wrap">
                <Composer
                  session={managerSession}
                  skills={state.skills}
                  inlineComments={inlineComments}
                  onRemoveComment={(id) =>
                    setInlineComments((prev) => prev.filter((c) => c.id !== id))
                  }
                  onClearComments={() => setInlineComments([])}
                  onChangeModel={(m) => tokiClient.setSessionModel(state.managerId, m)}
                  onSend={(text, images) => {
                    tokiClient.sendMessage(state.managerId, text, images);
                    if (centerView === 'bulletins') setCenterView('chat');
                  }}
                  onInterrupt={() => tokiClient.interruptSession(state.managerId)}
                  focusTrigger={composerFocusTick}
                  prefillText={composerPrefill}
                  onConsumedPrefill={() => setComposerPrefill(null)}
                />
              </div>
              </div>
            </div>
          )}
        </main>

        {/* Mutually exclusive right side panels: BdocsPanel or FilePanel */}
        <BdocsPanel
          doc={openBdoc}
          onAskAboutQuote={(quote, title) => {
            setCenterView('chat');
            exitCode();
            setComposerPrefill(`Regarding "${title}":\n> ${quote}\n\n`);
          }}
          onClose={() => setOpenBdocSlug(null)}
          callbacks={markdownCallbacks}
        />

        <FilePanel
          loc={openFileLoc}
          repos={state.repos}
          onOpenInCode={(repoId, path, line) => navigateCode(repoId, path, line)}
          onClose={() => setOpenFileLoc(null)}
        />
      </div>

      {/* Anchored Dropdowns & Popovers */}
      <Questions
        open={questionsOpen}
        anchorRef={qBtnRef}
        questions={state.questions}
        onAnswerGroup={(gk, ans) => tokiClient.answerQuestionGroup(gk, ans)}
        onDismiss={(key) => tokiClient.dismissQuestion(key)}
        onClose={() => setQuestionsOpen(false)}
      />

      <PrPanel
        open={prsOpen}
        anchorRef={prBtnRef}
        prs={state.prs}
        sessions={state.sessions}
        onAddPr={(url) => tokiClient.addPr(url)}
        onRefreshPr={(id) => tokiClient.refreshPr(id)}
        onDismissPr={(id, d) => tokiClient.dismissPr(id, d)}
        onOpenSession={openWorkerPanel}
        onClose={() => setPrsOpen(false)}
      />

      <RunningProcesses
        open={procsOpen}
        anchorRef={procBtnRef}
        processes={state.processes}
        onOpenSession={openWorkerPanel}
        onClose={() => setProcsOpen(false)}
      />

      <NotificationBell
        open={notifsOpen}
        anchorRef={notifBtnRef}
        prefs={notifPrefs}
        onChange={(next) => {
          setNotifPrefs(next);
          saveNotificationPrefs(next);
        }}
        onClose={() => setNotifsOpen(false)}
      />

      <ManagerControls
        open={settingsOpen}
        anchorRef={settingsBtnRef}
        settings={state.settings}
        onUpdate={(patch) => tokiClient.updateSettings(patch)}
        onClose={() => setSettingsOpen(false)}
      />

      <AnchoredDropdown
        open={handoffOpen}
        anchorRef={handoffBtnRef}
        align="left"
        className="popover"
        onClose={() => setHandoffOpen(false)}
      >
        <div className="dropdown-head">
          <h2 className="dropdown-title">Manager Handoff</h2>
          <button type="button" className="icon-btn" onClick={() => setHandoffOpen(false)}>
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className="dropdown-body">
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.5 }}>
            Rotates the manager onto a fresh context window in 3 steps: records open state, spawns a
            replacement manager with the same model and open questions, and retires the prior session.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="ghost small" onClick={() => setHandoffOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="primary small"
              disabled={state.handoff.active}
              onClick={() => {
                setHandoffOpen(false);
                tokiClient.startHandoff();
              }}
            >
              Start handoff
            </button>
          </div>
        </div>
      </AnchoredDropdown>

      {/* Modals */}
      <SpawnDialog
        open={spawnOpen}
        repos={state.repos}
        onSpawn={(req) => {
          const id = tokiClient.spawnSession(req);
          openWorkerPanel(id);
        }}
        onClose={() => setSpawnOpen(false)}
      />

      <CodeSearch
        open={codeSearch.open}
        initialMode={codeSearch.mode}
        repos={state.repos}
        selectedRoots={state.selectedCodeRoots}
        onSelectHit={(repoId, path, line) => navigateCode(repoId, path, line)}
        onToggleRoot={(ids) => tokiClient.setSelectedCodeRoots(ids)}
        onClose={() => setCodeSearch((s) => ({ ...s, open: false }))}
      />

      <ImageViewer
        src={viewerImage?.src ?? null}
        alt={viewerImage?.alt}
        onClose={() => setViewerImage(null)}
      />

      {/* Bottom-left Status Toasts */}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast${t.tone === 'warn' ? ' toast-warn' : t.tone === 'error' ? ' toast-error' : ''}`}
          >
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
