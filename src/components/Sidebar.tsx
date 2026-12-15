import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { AgentView, UsageState } from '../../shared/types.ts';
import { formatRelativeAge } from '../chatItems.ts';
import { isWindowActive, subscribeWindowActivity } from '../windowActivity.ts';
import {
  canArchiveAgent,
  filterAndGroupSessions,
  filterSidebarSessions,
  isDoneAgent,
  isNeedsAttentionAgent,
  isWorkingAgent,
  rowActionFor,
  type SidebarTab,
} from './sidebarGroups.ts';
import {
  Art,
  Badge,
  BadgeAperture,
  Icon,
  LogoMark,
  MOTIF_MAX,
  MOTIF_MIN,
  SidebarMotif,
  badgeFor,
} from './icons.tsx';
import { stateLabel } from './StateDot.tsx';
import { StepLine } from './StepLine.tsx';
import { Board } from './Board.tsx';
import './sidebar.css';

export type SidebarMode = 'docked' | 'floating';

export const SIDEBAR_MODE_KEY = 'toki.sidebarMode';

const FLOATING_CLOSE_DELAY_MS = 260;

function readStoredSidebarMode(): SidebarMode {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_MODE_KEY);
    if (raw === 'floating' || raw === 'docked') return raw;
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'docked';
}

export function useSidebarMode(bindShortcut = true): {
  mode: SidebarMode;
  setMode: React.Dispatch<React.SetStateAction<SidebarMode>>;
  toggle: () => void;
} {
  const [mode, setMode] = useState<SidebarMode>(() => readStoredSidebarMode());

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_MODE_KEY, mode);
    } catch {
      // Ignore storage access errors
    }
  }, [mode]);

  const toggle = useCallback(() => {
    setMode((prev) => (prev === 'docked' ? 'floating' : 'docked'));
  }, []);

  useEffect(() => {
    if (!bindShortcut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bindShortcut, toggle]);

  return { mode, setMode, toggle };
}

function statusIconName(s: AgentView) {
  const state = s.lifecycle ?? s.state;
  if ((state === 'needs_attention' || s.state === 'needs_attention') && s.attentionReason === 'prompt') {
    return 'approval' as const;
  }
  if (state === 'needs_attention' || s.state === 'needs_attention') return 'needs' as const;
  if (isWorkingAgent(s)) return 'working' as const;
  if (state === 'error' || s.state === 'error') return 'error' as const;
  if (isDoneAgent(s)) return 'done' as const;
  return 'idle' as const;
}

function statusClass(s: AgentView): string {
  const state = s.lifecycle ?? s.state;
  if ((state === 'needs_attention' || s.state === 'needs_attention') && s.attentionReason === 'prompt') {
    return 'st-approval';
  }
  if (state === 'needs_attention' || s.state === 'needs_attention') return 'st-needs';
  if (isWorkingAgent(s)) return 'st-working';
  if (state === 'error' || s.state === 'error') return 'st-error';
  if (isDoneAgent(s)) return 'st-done';
  return 'st-idle';
}

function formatUsageTokens(tokens: number): string {
  if (tokens <= 0) return '0 tokens';
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M tokens`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}k tokens`;
  return `${tokens} tokens`;
}

function isEditableElement(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function hasOpenOverlayLock(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector(
      '[role="dialog"], [role="menu"], [role="alertdialog"], .popover, .overlay',
    ),
  );
}

export interface SidebarProps {
  sessions: AgentView[];
  selectedId: string;
  usage: UsageState;
  sweepingIds: Set<string>;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  sidebarMode?: SidebarMode;
  drawerOpen?: boolean;
  onSetDrawerOpen?: (open: boolean) => void;
  agentPanelOpen?: boolean;
  onToggleSidebarMode?: () => void;
  onSelectSession: (id: string) => void;
  onOpenSpawn: () => void;
  onArchiveSession: (id: string, archived: boolean) => void;
  onMarkDone: (id: string, done: boolean) => void;
  onArchiveAllDone: () => void;
  onBrandClick: () => void;
  handoffButton?: React.ReactNode;
}

export function Sidebar({
  sessions,
  selectedId,
  usage,
  sweepingIds,
  searchInputRef,
  sidebarMode: sidebarModeProp,
  drawerOpen: drawerOpenProp,
  onSetDrawerOpen,
  agentPanelOpen = false,
  onToggleSidebarMode: _onToggleSidebarMode,
  onSelectSession,
  onOpenSpawn,
  onArchiveSession,
  onMarkDone,
  onArchiveAllDone,
  onBrandClick,
  handoffButton: _handoffButton,
}: SidebarProps) {
  void _handoffButton;
  void _onToggleSidebarMode;

  const internalMode = useSidebarMode(sidebarModeProp === undefined);
  const effectiveMode: SidebarMode = sidebarModeProp ?? internalMode.mode;
  const isFloating = effectiveMode === 'floating';

  const [internalDrawerOpen, setInternalDrawerOpen] = useState(false);
  const isDrawerOpen = drawerOpenProp ?? internalDrawerOpen;

  const setDrawerOpen = useCallback(
    (next: boolean) => {
      if (drawerOpenProp === undefined) {
        setInternalDrawerOpen(next);
      }
      onSetDrawerOpen?.(next);
    },
    [drawerOpenProp, onSetDrawerOpen],
  );

  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<SidebarTab>('all');
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const [motifHeight, setMotifHeight] = useState<number>(0);
  const [confirmArchiveDone, setConfirmArchiveDone] = useState(false);

  const asideRef = useRef<HTMLElement | null>(null);
  const edgeRef = useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const [bandStyle, setBandStyle] = useState<{ y: number; h: number; visible: boolean }>({
    y: 0,
    h: 0,
    visible: false,
  });

  const cancelPendingClose = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const hasSidebarInputLock = useCallback(() => {
    const active = document.activeElement;
    return Boolean(asideRef.current && active && asideRef.current.contains(active) && isEditableElement(active));
  }, []);

  const isDrawerLocked = useCallback(() => {
    return hasSidebarInputLock() || hasOpenOverlayLock();
  }, [hasSidebarInputLock]);

  const scheduleFloatingClose = useCallback(() => {
    if (!isFloating) return;
    cancelPendingClose();
    if (isDrawerLocked()) return;
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      if (!isDrawerLocked()) {
        setDrawerOpen(false);
      }
    }, FLOATING_CLOSE_DELAY_MS);
  }, [isFloating, cancelPendingClose, isDrawerLocked, setDrawerOpen]);

  // Reset floating drawer state cleanly when switching sidebar mode
  useEffect(() => {
    cancelPendingClose();
    if (!isFloating) {
      setDrawerOpen(false);
    }
  }, [isFloating, cancelPendingClose, setDrawerOpen]);

  // Cleanup close timer on unmount
  useEffect(() => () => cancelPendingClose(), [cancelPendingClose]);

  // Close floating drawer when window loses activity unless locked
  useEffect(() => {
    if (!isFloating) return;
    return subscribeWindowActivity((active) => {
      if (!active && !isDrawerLocked()) {
        cancelPendingClose();
        setDrawerOpen(false);
      }
    });
  }, [isFloating, isDrawerLocked, cancelPendingClose, setDrawerOpen]);

  // Cancel pending close when hovering the open agent panel, schedule close on leave
  useEffect(() => {
    if (!isFloating || !isDrawerOpen) return;
    const panel = document.querySelector('.agent-panel');
    if (!panel) return;

    const onEnter = () => cancelPendingClose();
    const onLeave = (e: Event) => {
      const pe = e as PointerEvent;
      const next = pe.relatedTarget as Node | null;
      if (next && (asideRef.current?.contains(next) || edgeRef.current?.contains(next))) {
        return;
      }
      scheduleFloatingClose();
    };

    panel.addEventListener('pointerenter', onEnter);
    panel.addEventListener('pointerleave', onLeave);
    return () => {
      panel.removeEventListener('pointerenter', onEnter);
      panel.removeEventListener('pointerleave', onLeave);
    };
  }, [isFloating, isDrawerOpen, agentPanelOpen, cancelPendingClose, scheduleFloatingClose]);

  // Escape blurs focused sidebar input and closes floating drawer only when unlocked
  useEffect(() => {
    if (!isFloating || !isDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const active = document.activeElement;
      if (asideRef.current && active && asideRef.current.contains(active) && isEditableElement(active)) {
        active.blur();
      }
      if (!hasOpenOverlayLock()) {
        cancelPendingClose();
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFloating, isDrawerOpen, cancelPendingClose, setDrawerOpen]);

  const shown = useMemo(
    () => filterSidebarSessions(sessions, tab, query),
    [sessions, tab, query],
  );

  const groups = useMemo(
    () => filterAndGroupSessions(sessions, tab, query),
    [sessions, tab, query],
  );

  const needCount = useMemo(
    () => sessions.filter((s) => !s.archived && isNeedsAttentionAgent(s)).length,
    [sessions],
  );

  const doneArchivable = useMemo(
    () =>
      tab === 'archived'
        ? []
        : shown.filter((s) => !s.isManager && !s.archived && isDoneAgent(s) && canArchiveAgent(s)),
    [shown, tab],
  );

  useEffect(() => {
    if (doneArchivable.length === 0) {
      setConfirmArchiveDone(false);
    }
  }, [doneArchivable.length]);

  const handleNeedsYouClick = useCallback(() => {
    setTab('supervised');
    setViewMode('board');
    setQuery('');
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const needsCol = scrollRef.current?.querySelector<HTMLElement>('[data-board-col="needs"]');
        needsCol?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }, []);

  // Measure selected row to smoothly glide `.band` and compute adaptive SidebarMotif height (96..180px)
  useLayoutEffect(() => {
    const measureBand = () => {
      if (viewMode !== 'list') {
        setBandStyle((b) => (b.visible ? { ...b, visible: false } : b));
        return;
      }
      const row = rowRefs.current.get(selectedId);
      const list = listRef.current;
      if (!row || !list) {
        setBandStyle((b) => (b.visible ? { ...b, visible: false } : b));
        return;
      }
      setBandStyle({
        y: row.offsetTop,
        h: row.offsetHeight,
        visible: true,
      });
    };

    const checkMotif = () => {
      if (viewMode !== 'list') {
        setMotifHeight(0);
        return;
      }
      const sc = scrollRef.current;
      const list = listRef.current;
      if (!sc || !list) {
        setMotifHeight(0);
        return;
      }
      const free = sc.clientHeight - list.offsetHeight;
      if (free >= MOTIF_MIN) {
        setMotifHeight(Math.min(MOTIF_MAX, Math.floor(free)));
      } else {
        setMotifHeight(0);
      }
    };

    const update = () => {
      measureBand();
      checkMotif();
    };

    update();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      if (scrollRef.current) ro.observe(scrollRef.current);
      if (listRef.current) ro.observe(listRef.current);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [selectedId, groups, viewMode, doneArchivable.length]);

  const totalSpend = Math.max(0.01, usage.todayUsd);
  const spendParts = usage.todayUsd.toFixed(2).split('.');

  const handleAsidePointerEnter = () => {
    if (!isFloating) return;
    cancelPendingClose();
  };

  const handleAsidePointerLeave = (e: React.PointerEvent) => {
    if (!isFloating) return;
    const next = e.relatedTarget as Node | null;
    if (next) {
      if (edgeRef.current?.contains(next)) return;
      const panel = document.querySelector('.agent-panel');
      if (panel?.contains(next)) return;
    }
    scheduleFloatingClose();
  };

  const handleAsideFocusCapture = () => {
    if (!isFloating) return;
    cancelPendingClose();
    if (!isDrawerOpen) {
      setDrawerOpen(true);
    }
  };

  const handleEdgePointerEnter = () => {
    if (!isFloating) return;
    if (!isWindowActive()) return;
    cancelPendingClose();
    setDrawerOpen(true);
  };

  const handleEdgePointerLeave = (e: React.PointerEvent) => {
    if (!isFloating || !isDrawerOpen) return;
    const next = e.relatedTarget as Node | null;
    if (next && asideRef.current?.contains(next)) return;
    scheduleFloatingClose();
  };

  const handleEdgeClick = () => {
    if (!isFloating) return;
    cancelPendingClose();
    setDrawerOpen(true);
  };

  const emptyMessage =
    query.trim().length > 0
      ? 'No matching sessions'
      : tab === 'archived'
        ? 'No archived sessions.'
        : 'No sessions yet.';

  return (
    <div className={`sidebar-slot${isFloating ? ' floating' : ''}`}>
      {isFloating && (
        <button
          ref={edgeRef}
          type="button"
          className={`sidebar-edge-trigger${isDrawerOpen ? ' is-open' : ''}`}
          aria-label="Open sidebar"
          title="Open sidebar (⌘S to dock)"
          onPointerEnter={handleEdgePointerEnter}
          onPointerLeave={handleEdgePointerLeave}
          onClick={handleEdgeClick}
        >
          <span className="sidebar-edge-pill" aria-hidden="true" />
        </button>
      )}

      <aside
        ref={asideRef}
        className={`agent-list${isFloating ? ' floating' : ''}${isFloating && !isDrawerOpen ? ' closed' : ''}`}
        aria-label="Agent sessions"
        aria-hidden={isFloating && !isDrawerOpen ? true : undefined}
        onPointerEnter={handleAsidePointerEnter}
        onPointerLeave={handleAsidePointerLeave}
        onFocusCapture={handleAsideFocusCapture}
      >
        <div className="side-head">
          <Art name="side" className={needCount > 0 ? 'hole' : undefined} />
          <div className="brand-row">
            <button
              type="button"
              className="brand-btn"
              onClick={onBrandClick}
              title="Return to Manager Chat"
            >
              <LogoMark size={34} />
              <span className="wordmark">toki</span>
            </button>
          </div>
          {needCount > 0 && (
            <button
              type="button"
              className="side-need"
              onClick={handleNeedsYouClick}
              title="Jump to agents needing attention"
              aria-label={`${needCount} Needs you`}
            >
              <span className="side-need-num tabular">{needCount}</span>
              <span className="side-need-label">Needs you</span>
            </button>
          )}
        </div>

        <div className="side-toolbar">
          <div className="side-search-wrap">
            <Icon name="search" size={14} className="side-search-icon" />
            <input
              ref={searchInputRef}
              type="text"
              className="side-search"
              placeholder="Search sessions"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search sessions"
            />
            {query ? (
              <button
                type="button"
                className="side-search-clear"
                onClick={() => setQuery('')}
                aria-label="Clear search"
              >
                <Icon name="close" size={14} />
              </button>
            ) : (
              <kbd className="side-search-kbd">⌘K</kbd>
            )}
          </div>
          <button
            type="button"
            className="new-agent-btn"
            title="Spawn new worker agent"
            aria-label="Spawn new worker agent"
            onClick={onOpenSpawn}
          >
            <Icon name="plus" size={16} />
          </button>
        </div>

        <div className="side-tabs-row">
          <div className="side-tabs" role="tablist">
            {(['all', 'supervised', 'archived'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={`side-tab${tab === t ? ' active' : ''}`}
                onClick={() => setTab(t)}
              >
                {t === 'all' ? 'All' : t === 'supervised' ? 'Supervised' : 'Archived'}
              </button>
            ))}
          </div>
          <div className="view-switch" role="group" aria-label="View mode">
            <button
              type="button"
              className={`view-switch-btn${viewMode === 'list' ? ' active' : ''}`}
              title="List view"
              aria-label="List view"
              onClick={() => setViewMode('list')}
            >
              <Icon name="list" size={14} />
            </button>
            <button
              type="button"
              className={`view-switch-btn${viewMode === 'board' ? ' active' : ''}`}
              title="Board view"
              aria-label="Board view"
              onClick={() => setViewMode('board')}
            >
              <Icon name="board" size={14} />
            </button>
          </div>
        </div>

        <div ref={scrollRef} className="side-scroll">
          {viewMode === 'board' ? (
            <Board
              sessions={shown}
              selectedId={selectedId}
              sweepingIds={sweepingIds}
              onSelect={onSelectSession}
              onMarkDone={onMarkDone}
              onArchiveDone={onArchiveAllDone}
              onArchiveSession={onArchiveSession}
            />
          ) : (
            <>
              <div ref={listRef} className="side-list-inner">
                <div
                  className="band"
                  style={{
                    transform: `translateY(${bandStyle.y}px)`,
                    height: bandStyle.h,
                    opacity: bandStyle.visible ? 1 : 0,
                  }}
                />
                {groups.length === 0 ? (
                  <div className="side-empty-state">{emptyMessage}</div>
                ) : (
                  groups.map((grp) => (
                    <React.Fragment key={grp.key}>
                      {grp.label && (
                        <div className="side-group-label">
                          <span className="side-group-title">{grp.label}</span>
                          <span className="side-group-dots" aria-hidden="true" />
                          <span className="side-group-count tabular">{grp.sessions.length}</span>
                        </div>
                      )}
                      {grp.sessions.map((s) => {
                        const isSelected = selectedId === s.id;
                        const isSweep = sweepingIds.has(s.id);
                        const workingNow = isWorkingAgent(s);
                        const isWorkingOrNeeds = workingNow || isNeedsAttentionAgent(s);
                        const action = rowActionFor(s);
                        const badge = badgeFor(s.id, s.isManager);
                        const statusText =
                          !s.isManager && s.repoName
                            ? `${stateLabel(s)} · ${s.repoName}`
                            : stateLabel(s);

                        return (
                          <button
                            key={s.id}
                            ref={(el) => {
                              if (el) rowRefs.current.set(s.id, el);
                              else rowRefs.current.delete(s.id);
                            }}
                            type="button"
                            className={`row${isSelected ? ' selected' : ''}${s.archived ? ' is-archived' : ''}${isSweep ? ' sweep' : ''}${action ? ' has-action' : ''}`}
                            onClick={() => onSelectSession(s.id)}
                          >
                            <div className="badge-cell">
                              {isSelected && <BadgeAperture hourPos={badge.hour} />}
                              <Badge
                                id={s.id}
                                isManager={s.isManager}
                                size={28}
                                working={workingNow}
                              />
                            </div>
                            <div className="row-body">
                              <div className="row-line1">
                                <span className="row-name">{s.name}</span>
                                <div className="row-right">
                                  <span className="row-time tabular">
                                    {formatRelativeAge(s.updatedAt)}
                                  </span>
                                  {action && (
                                    <span
                                      className="row-action"
                                      role="button"
                                      tabIndex={0}
                                      title={
                                        action === 'restore' ? 'Restore session' : 'Archive session'
                                      }
                                      aria-label={
                                        action === 'restore' ? 'Restore session' : 'Archive session'
                                      }
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onArchiveSession(s.id, action === 'archive');
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          onArchiveSession(s.id, action === 'archive');
                                        }
                                      }}
                                    >
                                      <Icon name={action} size={14} />
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="row-line2">
                                <div className={`row-status ${statusClass(s)}`}>
                                  <Icon name={statusIconName(s)} size={14} />
                                  <span className="row-status-text">{statusText}</span>
                                </div>
                                {!s.isManager && !s.supervised && (
                                  <span
                                    className="row-sup is-unsupervised"
                                    title="Not supervised by manager"
                                  >
                                    <Icon name="eyeoff" size={14} />
                                  </span>
                                )}
                              </div>
                              {isWorkingOrNeeds && <StepLine text={s.stepText} />}
                              {s.approval && (
                                <div className="row-approval-note" title={s.approval.command}>
                                  {s.approval.command}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </React.Fragment>
                  ))
                )}

                {doneArchivable.length > 0 && (
                  <div className="side-done-bar">
                    {confirmArchiveDone ? (
                      <div className="side-done-confirm">
                        <button
                          type="button"
                          className="side-done-btn side-done-btn-danger"
                          onClick={() => {
                            onArchiveAllDone();
                            setConfirmArchiveDone(false);
                          }}
                        >
                          Archive {doneArchivable.length} Done
                        </button>
                        <button
                          type="button"
                          className="side-done-btn"
                          onClick={() => setConfirmArchiveDone(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="side-done-btn side-done-trigger"
                        onClick={() => setConfirmArchiveDone(true)}
                      >
                        <Icon name="archive" size={14} />
                        <span>Close and archive Done ({doneArchivable.length})</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {motifHeight >= MOTIF_MIN && (
                <div className="side-motif-wrap" style={{ height: `${motifHeight}px` }}>
                  <SidebarMotif
                    variant={tab === 'archived' ? 'orrery' : 'clock'}
                    height={motifHeight}
                  />
                </div>
              )}
            </>
          )}
        </div>

        <details className="usage-panel">
          <summary className="usage-summary">
            <div className="usage-head-row">
              <span className="usage-label">TODAY</span>
              <span className="usage-tokens tabular">
                {usage.ready ? formatUsageTokens(usage.todayTokens) : 'Counting…'}
              </span>
            </div>
            <div className="usage-spend tabular">
              {usage.ready ? (
                <>
                  <span>${spendParts[0]}</span>
                  <span className="usage-spend-cents">.{spendParts[1]}</span>
                </>
              ) : (
                <span className="usage-spend-loading">Counting…</span>
              )}
            </div>
            {usage.entries.length > 0 && usage.todayUsd > 0 && (
              <div className="usage-bar" aria-hidden="true">
                {usage.entries.map((e) => {
                  const b = badgeFor(e.sessionId, e.isManager);
                  return (
                    <div
                      key={e.sessionId}
                      className="usage-bar-seg"
                      style={{
                        width: `${(e.spendUsd / totalSpend) * 100}%`,
                        background: `var(--side-w-${b.color})`,
                      }}
                      title={`${e.sessionName}: $${e.spendUsd.toFixed(2)}`}
                    />
                  );
                })}
              </div>
            )}
          </summary>
          <div className="usage-breakdown">
            {usage.entries.length === 0 ? (
              <div className="usage-empty">No spend recorded today</div>
            ) : (
              [...usage.entries]
                .sort((a, b) => b.spendUsd - a.spendUsd)
                .map((e) => {
                  const b = badgeFor(e.sessionId, e.isManager);
                  return (
                    <div key={e.sessionId} className="usage-row">
                      <div className="usage-row-left">
                        <span
                          className="usage-dot"
                          style={{ background: `var(--side-w-${b.color})` }}
                        />
                        <span className="usage-row-name">{e.sessionName}</span>
                      </div>
                      <span className="usage-row-val tabular">
                        ${e.spendUsd.toFixed(2)} · {(e.tokens / 1000).toFixed(0)}k
                      </span>
                    </div>
                  );
                })
            )}
          </div>
        </details>
      </aside>
    </div>
  );
}
