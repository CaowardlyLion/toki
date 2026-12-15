import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AgentView, ConsoleState, InlineComment } from '../shared/types.ts';
import type { CodeSearchMode } from '../shared/code.ts';
import type { FileLocMatch } from '../shared/links.ts';
import { tokiClient, type ToastItem } from './api.ts';
import { isDesktopShell, useCodeRoute } from './codeRoute.ts';
import {
  loadNotificationPrefs,
  saveNotificationPrefs,
  type NotificationPrefs,
  type NotificationTarget,
} from './notifications.ts';
import { useNotifications } from './useNotifications.ts';
import { usePresence } from './usePresence.ts';
import { Art, Badge, Icon } from './components/icons.tsx';
import { Sidebar, useSidebarMode } from './components/Sidebar.tsx';
import { canArchiveAgent } from './components/sidebarGroups.ts';
import { MessageList, SideAnswers } from './components/MessageList.tsx';
import { Composer } from './components/Composer.tsx';
import { InlineCommentsProvider } from './components/InlineComments.tsx';
import { ThreadFind } from './components/ThreadFind.tsx';
import { ApprovalNotice } from './components/ApprovalNotice.tsx';
import { Bulletins } from './components/Bulletins.tsx';
import { Questions } from './components/Questions.tsx';
import { PrPanel } from './components/PrPanel.tsx';
import { NotificationBell } from './components/NotificationBell.tsx';
import { ManagerControls } from './components/ManagerControls.tsx';
import { ManagerHandoffButton, ManagerHandoffStrip } from './components/ManagerHandoff.tsx';
import { RunningProcesses } from './components/RunningProcesses.tsx';
import { SpawnDialog } from './components/SpawnDialog.tsx';
import { BdocsPanel } from './components/BdocsPanel.tsx';
import { FilePanel } from './components/FilePanel.tsx';
import { CodeView } from './components/CodeView.tsx';
import { CodeSearch } from './components/CodeSearch.tsx';
import { ImageViewer } from './components/ImageViewer.tsx';
import { ModelSelect } from './components/ModelSelect.tsx';
import { StateDot, stateLabel } from './components/StateDot.tsx';
import type { MarkdownCallbacks } from './components/Markdown.tsx';
import './components/chat.css';

const EASTERN_TZ = 'America/New_York';

function useLiveClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function easternYmd(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: EASTERN_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function getEasternTimeZoneAbbr(d: Date): string {
  try {
    const part = new Intl.DateTimeFormat('en-US', {
      timeZone: EASTERN_TZ,
      timeZoneName: 'short',
    })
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

  const startDay = easternYmd(start);
  const today = easternYmd(now);
  const tomorrowDate = new Date(now.getTime() + 86_400_000);
  const tomorrow = easternYmd(tomorrowDate);

  const dayLabel =
    startDay === today
      ? 'TODAY'
      : startDay === tomorrow
        ? 'TOMORROW'
        : start.toLocaleDateString('en-US', { timeZone: EASTERN_TZ, weekday: 'short' }).toUpperCase();
  const timeLabel = start.toLocaleTimeString('en-US', {
    timeZone: EASTERN_TZ,
    hour: 'numeric',
    minute: '2-digit',
  });
  return `NEXT MEETING, ${dayLabel}, ${timeLabel}`;
}

function managerStatusIcon(session: AgentView) {
  if (session.state === 'needs_attention' && session.attentionReason === 'prompt') {
    return 'approval' as const;
  }
  if (session.state === 'needs_attention') return 'needs' as const;
  if (session.state === 'working' || session.compacting) return 'working' as const;
  if (session.state === 'error') return 'error' as const;
  if (session.done || session.state === 'done') return 'done' as const;
  return 'idle' as const;
}

function AgentSidePanel({
  session,
  state,
  floating,
  callbacks,
  onClose,
}: {
  session: AgentView | null;
  state: ConsoleState;
  floating: boolean;
  callbacks: MarkdownCallbacks;
  onClose: () => void;
}) {
  const lastAgentRef = useRef<AgentView | null>(null);
  if (session) lastAgentRef.current = session;
  const activeSession = session ?? lastAgentRef.current;

  const { mounted, closing } = usePresence(Boolean(session));
  if (!mounted || !activeSession) return null;

  const archivable = canArchiveAgent(activeSession);

  return (
    <aside
      className={`agent-panel${floating ? ' floating' : ''}${closing ? ' closing' : ''}`}
      aria-label={`Worker session ${activeSession.name}`}
    >
      <div className="panel-head">
        <div className="panel-head-left">
          <Badge id={activeSession.id} size={20} working={activeSession.state === 'working'} />
          <span className="panel-head-title">{activeSession.name}</span>
          <StateDot agent={activeSession} />
        </div>
        <div className="panel-head-actions">
          <button
            type="button"
            className={`icon-btn${activeSession.supervised ? ' active' : ''}`}
            title={
              activeSession.supervised
                ? 'Supervised (click to unsupervise)'
                : 'Unsupervised (click to supervise)'
            }
            onClick={() => tokiClient.toggleSupervise(activeSession.id)}
          >
            <Icon name={activeSession.supervised ? 'supervised' : 'eyeoff'} size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn${activeSession.done ? ' active' : ''}`}
            title={activeSession.done ? 'Mark active' : 'Mark done'}
            onClick={() => tokiClient.setDone(activeSession.id, !activeSession.done)}
          >
            <Icon name="done" size={16} />
          </button>
          {archivable && (
            <button
              type="button"
              className="icon-btn"
              title={activeSession.archived ? 'Restore session' : 'Archive session'}
              onClick={() => tokiClient.setArchived(activeSession.id, !activeSession.archived)}
            >
              <Icon name={activeSession.archived ? 'restore' : 'archive'} size={16} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close worker panel"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      </div>

      <div className="panel-meta-strip">
        <span className="agent-panel-repo">
          {activeSession.repoName}
          {activeSession.branch ? ` · ${activeSession.branch}` : ''}
        </span>
        <div className="agent-panel-model">
          <ModelSelect
            value={activeSession.model}
            models={state.availableModels}
            disabled={activeSession.state === 'working'}
            onChange={(m) => tokiClient.setSessionModel(activeSession.id, m)}
          />
        </div>
      </div>

      {activeSession.approval && (
        <div className="agent-panel-approval">
          <ApprovalNotice
            session={activeSession}
            onAnswer={(option) => {
              tokiClient.sendMessage(activeSession.id, option);
            }}
          />
        </div>
      )}

      <MessageList
        session={activeSession}
        messages={state.transcripts[activeSession.id] ?? []}
        stream={state.streams[activeSession.id]}
        pending={state.pending}
        foldUpdates={false}
        compact
        onForceSend={() => tokiClient.forceSend(activeSession.id)}
        onDismissPending={(id) => tokiClient.dismissPending(id)}
        callbacks={callbacks}
      />

      <div className="agent-panel-composer">
        <Composer
          session={activeSession}
          skills={state.skills}
          models={state.availableModels}
          compact
          onChangeModel={(m) => tokiClient.setSessionModel(activeSession.id, m)}
          onSend={(text, images) => tokiClient.sendMessage(activeSession.id, text, images)}
          onInterrupt={() => tokiClient.interruptSession(activeSession.id)}
        />
      </div>
    </aside>
  );
}

export function App() {
  const [state, setState] = useState<ConsoleState>(() => tokiClient.getState());
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [bulletinsOpen, setBulletinsOpen] = useState(false);
  const [projectsMounted, setProjectsMounted] = useState(false);
  const [chatReturn, setChatReturn] = useState(false);
  const [selectedBulletinId, setSelectedBulletinId] = useState<string | null>(
    () => state.bulletins.find((b) => b.status === 'active')?.id ?? null,
  );

  // Code routing & in-file search seed
  const { route: codeRoute, navigateCode: rawNavigateCode, exitCode } = useCodeRoute();
  const codeOpen = Boolean(codeRoute?.active);
  const [codeInitialSearch, setCodeInitialSearch] = useState<string | undefined>(undefined);

  const navigateCode = useCallback(
    (repoId?: string, path?: string, line?: number, searchQuery?: string) => {
      setCodeInitialSearch(searchQuery);
      rawNavigateCode(repoId, path, line);
    },
    [rawNavigateCode],
  );

  // Floating sidebar mode (persisted in localStorage, toggled on Cmd/Ctrl+S)
  const { mode: sidebarMode, toggle: toggleSidebarMode } = useSidebarMode(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Mutually exclusive side panels
  const [openAgentId, setOpenAgentId] = useState<string | null>(null);
  const [openBdocSlug, setOpenBdocSlug] = useState<string | null>(null);
  const [openFileLoc, setOpenFileLoc] = useState<FileLocMatch | null>(null);

  // Anchored dropdowns & overlays
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [prsOpen, setPrsOpen] = useState(false);
  const [notifsOpen, setNotifsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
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
  const qBtnRef = useRef<HTMLButtonElement | null>(null);
  const prBtnRef = useRef<HTMLButtonElement | null>(null);
  const notifBtnRef = useRef<HTMLButtonElement | null>(null);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);

  const now = useLiveClock();
  const returnTimerRef = useRef<number | null>(null);

  const triggerChatReturn = useCallback(() => {
    setChatReturn(true);
    if (returnTimerRef.current !== null) window.clearTimeout(returnTimerRef.current);
    returnTimerRef.current = window.setTimeout(() => {
      setChatReturn(false);
      returnTimerRef.current = null;
    }, 240);
  }, []);

  useEffect(() => {
    return () => {
      if (returnTimerRef.current !== null) window.clearTimeout(returnTimerRef.current);
    };
  }, []);

  // Reset lazily mounted Projects MessageList when manager session changes
  useEffect(() => {
    setProjectsMounted(false);
    setInlineComments([]);
  }, [state.managerId]);

  // Close right-hand document/file drawers when entering full-page CodeView
  useEffect(() => {
    if (codeOpen) {
      setOpenFileLoc(null);
      setOpenBdocSlug(null);
    }
  }, [codeOpen]);

  const showChat = useCallback(() => {
    if (projectsOpen || bulletinsOpen) triggerChatReturn();
    setProjectsOpen(false);
    setBulletinsOpen(false);
  }, [projectsOpen, bulletinsOpen, triggerChatReturn]);

  const toggleProjects = useCallback(() => {
    setBulletinsOpen(false);
    setProjectsOpen((open) => {
      if (open) {
        triggerChatReturn();
        return false;
      }
      setProjectsMounted(true);
      return true;
    });
  }, [triggerChatReturn]);

  const toggleBulletins = useCallback(() => {
    setProjectsOpen(false);
    setBulletinsOpen((open) => {
      if (open) {
        triggerChatReturn();
        return false;
      }
      return true;
    });
  }, [triggerChatReturn]);

  const openBulletins = useCallback((id?: string) => {
    if (id) setSelectedBulletinId(id);
    setProjectsOpen(false);
    setBulletinsOpen(true);
    exitCode();
  }, [exitCode]);

  const closeAllDropdowns = useCallback(() => {
    setQuestionsOpen(false);
    setPrsOpen(false);
    setNotifsOpen(false);
    setSettingsOpen(false);
  }, []);

  // Mutual exclusion panel openers
  const openWorkerPanel = useCallback(
    (sessionId: string) => {
      if (sessionId === state.managerId) {
        setOpenAgentId(null);
        showChat();
        exitCode();
        return;
      }
      setOpenBdocSlug(null);
      setOpenFileLoc(null);
      setOpenAgentId((cur) => (cur === sessionId ? null : sessionId));
    },
    [state.managerId, showChat, exitCode],
  );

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

  // Desktop notification click navigation
  const handleNotificationNavigate = useCallback(
    (target: NotificationTarget) => {
      if (target.kind === 'chat') {
        showChat();
        exitCode();
      } else if (target.kind === 'session') {
        openWorkerPanel(target.sessionId);
      } else if (target.kind === 'question') {
        exitCode();
        closeAllDropdowns();
        setQuestionsOpen(true);
      } else if (target.kind === 'bulletin') {
        openBulletins(target.bulletinId);
      }
    },
    [showChat, exitCode, openWorkerPanel, closeAllDropdowns, openBulletins],
  );

  useNotifications(state, notifPrefs, handleNotificationNavigate);

  // Subscribe to mock client state, toasts, and row sweeps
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
    return () => {
      unsubState();
      unsubToast();
      unsubSweep();
    };
  }, []);

  // Global keyboard shortcuts (Cmd+S handled by useSidebarMode; Cmd+F handled by ThreadFind/CodeView)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod || e.altKey) return;
      const k = e.key.toLowerCase();

      if (k === 'k' && !e.shiftKey) {
        e.preventDefault();
        if (sidebarMode === 'floating') setDrawerOpen(true);
        window.requestAnimationFrame(() => {
          sidebarSearchRef.current?.focus();
          sidebarSearchRef.current?.select();
        });
      } else if (k === 'f' && e.shiftKey) {
        e.preventDefault();
        setCodeSearch({ open: true, mode: 'grep' });
      } else if (k === 'p' && !e.shiftKey && isDesktopShell()) {
        // Only intercept Cmd/Ctrl+P in desktop shell so browsers retain native printing
        e.preventDefault();
        setCodeSearch({ open: true, mode: 'grep' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarMode]);

  const managerSession =
    state.sessions.find((s) => s.id === state.managerId) ?? state.sessions[0];
  const openWorkerSession = openAgentId
    ? state.sessions.find((s) => s.id === openAgentId) ?? null
    : null;
  const openBdoc = openBdocSlug ? state.bdocs[openBdocSlug] ?? null : null;

  const openQuestionsCount = state.questions.filter((q) => q.status === 'open').length;
  const activeBulletinsCount = state.bulletins.filter((b) => b.status === 'active').length;
  const activePrsCount = state.prs.filter(
    (p) => !p.dismissed && p.state !== 'merged' && p.state !== 'closed',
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
      onOpenBulletin: openBulletins,
      onOpenImage: (src, alt) => setViewerImage({ src, alt }),
    }),
    [state.sessions, state.prs, openWorkerPanel, openFilePanel, openBdocPanel, closeAllDropdowns, openBulletins],
  );

  // Format header clock, date, timezone & upcoming meeting strictly in Eastern Time
  const timeStr = now.toLocaleTimeString('en-US', {
    timeZone: EASTERN_TZ,
    hour: 'numeric',
    minute: '2-digit',
  });
  const longDate = now.toLocaleDateString('en-US', {
    timeZone: EASTERN_TZ,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const shortDate = now.toLocaleDateString('en-US', {
    timeZone: EASTERN_TZ,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const tzAbbr = getEasternTimeZoneAbbr(now);

  const managerTranscript = state.transcripts[state.managerId] ?? [];
  const showChatMargins = !projectsOpen && !bulletinsOpen;

  return (
    <div className="app">
      <div className="window-drag" aria-hidden="true" />

      <div className={`body${sidebarMode === 'floating' ? ' sidebar-floating' : ''}${drawerOpen ? ' drawer-open' : ''}`}>
        <Sidebar
          sessions={state.sessions}
          selectedId={openAgentId ?? state.managerId}
          usage={state.usage}
          sweepingIds={sweepingIds}
          searchInputRef={sidebarSearchRef}
          sidebarMode={sidebarMode}
          drawerOpen={drawerOpen}
          onSetDrawerOpen={setDrawerOpen}
          agentPanelOpen={Boolean(openWorkerSession)}
          onToggleSidebarMode={toggleSidebarMode}
          onSelectSession={openWorkerPanel}
          onOpenSpawn={() => setSpawnOpen(true)}
          onArchiveSession={(id, arch) => tokiClient.setArchived(id, arch)}
          onMarkDone={(id, done) => tokiClient.setDone(id, done)}
          onArchiveAllDone={() => tokiClient.archiveAllDone()}
          onBrandClick={() => {
            setOpenAgentId(null);
            showChat();
            exitCode();
          }}
        />

        <AgentSidePanel
          session={openWorkerSession}
          state={state}
          floating={sidebarMode === 'floating'}
          callbacks={markdownCallbacks}
          onClose={() => setOpenAgentId(null)}
        />

        <main className="main">
          {codeOpen && codeRoute ? (
            <CodeView
              repos={state.repos}
              route={codeRoute}
              initialSearch={codeInitialSearch}
              onNavigate={(r, p, l) => navigateCode(r, p, l)}
              onOpenSearch={(mode) => setCodeSearch({ open: true, mode })}
              onExit={exitCode}
            />
          ) : (
            <InlineCommentsProvider
              key={state.managerId}
              comments={inlineComments}
              onAddComment={(c) => {
                setInlineComments((prev) => [...prev, c]);
                setComposerFocusTick((n) => n + 1);
              }}
              onRemoveComment={(id) =>
                setInlineComments((prev) => prev.filter((c) => c.id !== id))
              }
              onClearComments={() => setInlineComments([])}
            >
              <div className={`chat${chatReturn ? ' chat-return' : ''}`}>
                {/* 96px Editorial Header */}
                <header className="chat-head">
                  <Art name="chat" />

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
                              onClick={() =>
                                tokiClient.emitToast(`Opening ${state.nextMeeting?.title}`)
                              }
                            >
                              Join
                            </button>
                          )}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="chat-head-right">
                    <div className="anchored-wrap">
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
                      <Questions
                        open={questionsOpen}
                        anchorRef={qBtnRef}
                        inline
                        questions={state.questions}
                        bulletins={state.bulletins}
                        callbacks={markdownCallbacks}
                        onAnswerGroup={(gk, ans) => tokiClient.answerQuestionGroup(gk, ans)}
                        onDismiss={(key) => tokiClient.dismissQuestion(key)}
                        onClose={() => setQuestionsOpen(false)}
                      />
                    </div>
                  </div>
                </header>

                {/* 44px Sub-bar */}
                <div className="chat-subbar">
                  <div className="subbar-left">
                    <div className="anchored-wrap">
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
                      <ManagerControls
                        open={settingsOpen}
                        anchorRef={settingsBtnRef}
                        inline
                        settings={state.settings}
                        availableModels={state.availableModels}
                        onUpdate={(patch) => tokiClient.updateSettings(patch)}
                        onClose={() => setSettingsOpen(false)}
                      />
                    </div>

                    <ManagerHandoffButton
                      manager={managerSession}
                      handoff={state.handoff}
                      onStart={() => tokiClient.startHandoff()}
                    />
                  </div>

                  <div className="subbar-right">
                    <button
                      type="button"
                      className={`subbar-action${projectsOpen ? ' active' : ''}`}
                      onClick={toggleProjects}
                    >
                      <Icon name="project" size={14} />
                      <span>Projects</span>
                    </button>

                    <button
                      type="button"
                      className={`subbar-action${bulletinsOpen ? ' active' : ''}`}
                      onClick={toggleBulletins}
                    >
                      <Icon name="bulletin" size={14} />
                      <span>
                        Bulletins{activeBulletinsCount > 0 ? ` (${activeBulletinsCount})` : ''}
                      </span>
                    </button>

                    <div className="anchored-wrap">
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
                        <Icon name="pr" size={14} />
                        <span className="tabular">
                          {activePrsCount} pull {activePrsCount === 1 ? 'request' : 'requests'}
                        </span>
                      </button>
                      <PrPanel
                        open={prsOpen}
                        anchorRef={prBtnRef}
                        inline
                        prs={state.prs}
                        sessions={state.sessions}
                        onAddPr={(url) => tokiClient.addPr(url)}
                        onRefreshPr={(id) => tokiClient.refreshPr(id)}
                        onDismissPr={(id, d) => tokiClient.dismissPr(id, d)}
                        onOpenSession={openWorkerPanel}
                        onClose={() => setPrsOpen(false)}
                      />
                    </div>

                    <div className="anchored-wrap">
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
                      <NotificationBell
                        open={notifsOpen}
                        anchorRef={notifBtnRef}
                        inline
                        prefs={notifPrefs}
                        onChange={(next) => {
                          setNotifPrefs(next);
                          saveNotificationPrefs(next);
                        }}
                        onClose={() => setNotifsOpen(false)}
                      />
                    </div>
                  </div>
                </div>

                <ManagerHandoffStrip
                  handoff={state.handoff}
                  onDismiss={() => tokiClient.dismissHandoff()}
                />

                {/* Margin watercolors & horological line art spanning the full workspace below sub-bar */}
                {showChatMargins && (
                  <div
                    className={`chat-margins${state.handoff.active ? ' has-handoff' : ''}${findOpen ? ' has-find' : ''}`}
                    aria-hidden="true"
                  >
                    <Art name="margin-left" />
                    <Art name="margin-right" />
                  </div>
                )}

                <div className="chat-workspace">
                  {/* Mounted Chat + Lazily-Mounted Projects MessageList under ThreadFind */}
                  <ThreadFind
                    enabled={!codeOpen && !bulletinsOpen}
                    scope={projectsOpen ? 'projects' : 'chat'}
                    onOpenChange={setFindOpen}
                  >
                    <MessageList
                      session={managerSession}
                      messages={managerTranscript}
                      stream={state.streams[state.managerId]}
                      pending={state.pending}
                      inlineComments={inlineComments}
                      projects={state.projects}
                      hidden={projectsOpen || bulletinsOpen}
                      foldUpdates
                      earlierAvailable={Boolean(state.earlierAvailable[state.managerId])}
                      onLoadEarlier={() => tokiClient.loadEarlier(state.managerId)}
                      onForceSend={() => tokiClient.forceSend(state.managerId)}
                      onDismissPending={(id) => tokiClient.dismissPending(id)}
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

                    {projectsMounted && (
                      <MessageList
                        session={managerSession}
                        messages={managerTranscript}
                        stream={undefined}
                        pending={[]}
                        inlineComments={inlineComments}
                        projects={state.projects}
                        bulletins={state.bulletins}
                        projectView
                        hidden={!projectsOpen}
                        foldUpdates
                        onOpenBulletins={() => openBulletins()}
                        callbacks={markdownCallbacks}
                      />
                    )}

                    {bulletinsOpen && (
                      <Bulletins
                        bulletins={state.bulletins}
                        projects={state.projects}
                        questions={state.questions}
                        selectedId={selectedBulletinId}
                        onSelect={setSelectedBulletinId}
                        onReply={(id, text) => {
                          tokiClient.replyToBulletin(id, text);
                          showChat();
                        }}
                        onDismiss={(id, d) => tokiClient.dismissBulletin(id, d)}
                        onAnswerQuestionGroup={(gk, ans) => tokiClient.answerQuestionGroup(gk, ans)}
                        onDismissQuestion={(key) => tokiClient.dismissQuestion(key)}
                        onClose={showChat}
                        callbacks={markdownCallbacks}
                      />
                    )}
                  </ThreadFind>

                  {/* Approval Banner, /btw SideAnswers, RunningProcesses chip & Persistent Composer aligned to 880px dock */}
                  <div className="chat-composer-dock">
                    {approvalWorker && !bulletinsOpen && (
                      <div className="composer-aux-row">
                        <ApprovalNotice
                          session={approvalWorker}
                          onOpenSession={openWorkerPanel}
                          onAnswer={(option) => {
                            tokiClient.sendMessage(approvalWorker.id, option);
                          }}
                        />
                      </div>
                    )}

                    <SideAnswers
                      answers={state.btwAnswers}
                      onDismiss={(id) => tokiClient.dismissBtw(id)}
                      callbacks={markdownCallbacks}
                    />

                    {state.processes.length > 0 && (
                      <div className="composer-aux-row">
                        <RunningProcesses
                          processes={state.processes}
                          onOpenSession={openWorkerPanel}
                        />
                      </div>
                    )}

                    <Composer
                      session={managerSession}
                      skills={state.skills}
                      models={state.availableModels}
                      inlineComments={inlineComments}
                      onRemoveComment={(id) =>
                        setInlineComments((prev) => prev.filter((c) => c.id !== id))
                      }
                      onClearComments={() => setInlineComments([])}
                      onChangeModel={(m) => tokiClient.setSessionModel(state.managerId, m)}
                      onSend={(text, images) => {
                        tokiClient.sendMessage(state.managerId, text, images);
                        if (bulletinsOpen) showChat();
                      }}
                      onInterrupt={() => tokiClient.interruptSession(state.managerId)}
                      focusTrigger={composerFocusTick}
                      prefillText={composerPrefill}
                      onConsumedPrefill={() => setComposerPrefill(null)}
                    />
                  </div>
                </div>
              </div>
            </InlineCommentsProvider>
          )}
        </main>

        {/* Mutually exclusive right side panels: BdocsPanel or FilePanel */}
        <BdocsPanel
          doc={openBdoc}
          managerSession={managerSession}
          skills={state.skills}
          onSendToManager={(text, images) => {
            tokiClient.sendMessage(state.managerId, text, images);
            showChat();
            exitCode();
          }}
          onInterruptManager={() => tokiClient.interruptSession(state.managerId)}
          onOpenBdoc={(slug) => openBdocPanel(slug)}
          onAskAboutQuote={(quote, title) => {
            showChat();
            exitCode();
            setComposerPrefill(`Regarding "${title}":\n> ${quote}\n\n`);
          }}
          onClose={() => setOpenBdocSlug(null)}
          callbacks={markdownCallbacks}
        />

        <FilePanel
          loc={openFileLoc}
          repos={state.repos}
          callbacks={markdownCallbacks}
          onOpenInCode={(repoId, path, line) => navigateCode(repoId, path, line)}
          onClose={() => setOpenFileLoc(null)}
        />
      </div>

      {/* Modals */}
      <SpawnDialog
        open={spawnOpen}
        repos={state.repos}
        skills={state.skills}
        models={state.availableModels}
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
        onSelectResult={(repoId, path, line, searchQuery) =>
          navigateCode(repoId, path, line, searchQuery)
        }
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
