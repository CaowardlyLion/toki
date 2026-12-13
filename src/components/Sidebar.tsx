import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { AgentSession, UsageState } from '../../shared/types.ts';
import { formatRelativeAge } from '../chatItems.ts';
import { filterAndGroupSessions, type SidebarTab } from './sidebarGroups.ts';
import { Art, Badge, Icon, LogoMark, SidebarMotif, sessionPalette } from './Icons.tsx';
import { stateLabel } from './StateDot.tsx';
import { StepLine } from './StepLine.tsx';
import { Board } from './Board.tsx';
import './sidebar.css';

function statusIconName(s: AgentSession) {
  if (s.state === 'needs_attention' && s.attentionReason === 'prompt') return 'approval' as const;
  if (s.state === 'needs_attention') return 'needs' as const;
  if (s.state === 'working' || (s.compacting && !s.done)) return 'working' as const;
  if (s.state === 'error') return 'error' as const;
  if (s.done || s.state === 'done') return 'done' as const;
  return 'idle' as const;
}

function statusClass(s: AgentSession): string {
  if (s.state === 'needs_attention' && s.attentionReason === 'prompt') return 'st-approval';
  if (s.state === 'needs_attention') return 'st-needs';
  if (s.state === 'working' || (s.compacting && !s.done)) return 'st-working';
  if (s.state === 'error') return 'st-error';
  if (s.done || s.state === 'done') return 'st-done';
  return 'st-idle';
}

function formatUsageTokens(tokens: number): string {
  if (tokens <= 0) return '0 tokens';
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M tokens`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}k tokens`;
  return `${tokens} tokens`;
}

function UnsupervisedIcon({ size = 12 }: { size?: number }) {
  return (
    <svg
      className="ic ic-unsupervised"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.2 8s2.2-3.5 5.8-3.5c1.1 0 2.1.3 2.9.8" />
      <path d="M13.8 8s-2.2 3.5-5.8 3.5c-1.1 0-2.1-.3-2.9-.8" />
      <path d="M6.7 6.7a1.9 1.9 0 0 0 2.6 2.6" />
      <line x1={2.6} y1={13.4} x2={13.4} y2={2.6} />
    </svg>
  );
}

export function Sidebar({
  sessions,
  selectedId,
  usage,
  sweepingIds,
  searchInputRef,
  onSelectSession,
  onOpenSpawn,
  onArchiveSession,
  onMarkDone,
  onArchiveAllDone,
  onBrandClick,
  handoffButton: _handoffButton,
}: {
  sessions: AgentSession[];
  selectedId: string;
  usage: UsageState;
  sweepingIds: Set<string>;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectSession: (id: string) => void;
  onOpenSpawn: () => void;
  onArchiveSession: (id: string, archived: boolean) => void;
  onMarkDone: (id: string, done: boolean) => void;
  onArchiveAllDone: () => void;
  onBrandClick: () => void;
  handoffButton?: React.ReactNode;
}) {
  void _handoffButton;
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<SidebarTab>('all');
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const [showMotif, setShowMotif] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [bandStyle, setBandStyle] = useState<{ y: number; h: number; visible: boolean }>({
    y: 0,
    h: 0,
    visible: false,
  });

  const groups = useMemo(
    () => filterAndGroupSessions(sessions, tab, query),
    [sessions, tab, query],
  );

  // Measure selected row to smoothly glide `.band` and evaluate SidebarMotif free space (96..180px)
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
        setShowMotif(false);
        return;
      }
      const sc = scrollRef.current;
      const list = listRef.current;
      if (!sc || !list) {
        setShowMotif(false);
        return;
      }
      const free = sc.clientHeight - list.offsetHeight;
      setShowMotif(free >= 96 && free <= 180);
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
  }, [selectedId, groups, viewMode]);

  const totalSpend = Math.max(0.01, usage.todayUsd);
  const spendParts = usage.todayUsd.toFixed(2).split('.');

  return (
    <aside className="agent-list" aria-label="Agent sessions">
      <div className="side-head">
        <Art variant="side" />
        <div className="brand-row">
          <button type="button" className="brand-btn" onClick={onBrandClick} title="Return to Manager Chat">
            <LogoMark size={30} />
            <span className="wordmark">toki</span>
          </button>
        </div>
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
              <Icon name="close" size={12} />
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
          <Icon name="plus" size={15} />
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
            sessions={sessions}
            selectedId={selectedId}
            onSelect={onSelectSession}
            onMarkDone={onMarkDone}
            onArchiveDone={onArchiveAllDone}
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
                <div className="side-empty-state">No matching sessions</div>
              ) : (
                groups.map((grp) => (
                  <React.Fragment key={grp.key}>
                    <div className="side-group-label">
                      <span className="side-group-title">{grp.label}</span>
                      <span className="side-group-dots" aria-hidden="true" />
                      <span className="side-group-count tabular">{grp.sessions.length}</span>
                    </div>
                    {grp.sessions.length === 0 && grp.emptyText ? (
                      <div className="side-group-empty">{grp.emptyText}</div>
                    ) : (
                      grp.sessions.map((s) => {
                        const isSelected = selectedId === s.id;
                        const isSweep = sweepingIds.has(s.id);
                        const isWorkingOrNeeds =
                          s.state === 'working' ||
                          (Boolean(s.compacting) && !s.done) ||
                          s.state === 'needs_attention';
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
                            className={`session-row${isSelected ? ' selected' : ''}${s.archived ? ' is-archived' : ''}${isSweep ? ' sweep' : ''}`}
                            onClick={() => onSelectSession(s.id)}
                          >
                            <div className="session-row-badge">
                              <Badge
                                id={s.id}
                                isManager={s.isManager}
                                size={24}
                                working={s.state === 'working' || (Boolean(s.compacting) && !s.done)}
                              />
                            </div>
                            <div className="session-row-body">
                              <div className="session-row-line1">
                                <span className="session-row-name">{s.name}</span>
                                <div className="session-row-right">
                                  <span className="session-row-time">{formatRelativeAge(s.updatedAt)}</span>
                                  {!s.isManager && (
                                    <span
                                      className="session-row-action"
                                      role="button"
                                      tabIndex={0}
                                      title={s.archived ? 'Restore session' : 'Archive session'}
                                      aria-label={s.archived ? 'Restore session' : 'Archive session'}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onArchiveSession(s.id, !s.archived);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          onArchiveSession(s.id, !s.archived);
                                        }
                                      }}
                                    >
                                      <Icon name={s.archived ? 'restore' : 'archive'} size={13} />
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="session-row-line2">
                                <div className={`session-row-status ${statusClass(s)}`}>
                                  <Icon name={statusIconName(s)} size={12} />
                                  <span className="session-row-status-text">{statusText}</span>
                                </div>
                                {!s.isManager && !s.supervised && (
                                  <span
                                    className="session-row-sup is-unsupervised"
                                    title="Not supervised by manager"
                                  >
                                    <UnsupervisedIcon size={12} />
                                  </span>
                                )}
                              </div>
                              {isWorkingOrNeeds && <StepLine text={s.stepText} />}
                              {s.approval && (
                                <div className="session-row-approval-note" title={s.approval.command}>
                                  {s.approval.command}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </React.Fragment>
                ))
              )}
            </div>
            {showMotif && (
              <div className="side-motif-wrap">
                <SidebarMotif />
              </div>
            )}
          </>
        )}
      </div>

      <details className="usage-panel">
        <summary className="usage-summary">
          <div className="usage-head-row">
            <span className="usage-label">TODAY</span>
            <span className="usage-tokens">
              {usage.ready ? formatUsageTokens(usage.todayTokens) : 'Counting…'}
            </span>
          </div>
          <div className="usage-spend">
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
                const p = sessionPalette(e.sessionId, e.isManager);
                return (
                  <div
                    key={e.sessionId}
                    className="usage-bar-seg"
                    style={{
                      width: `${(e.spendUsd / totalSpend) * 100}%`,
                      background: p.varColor,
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
                const p = sessionPalette(e.sessionId, e.isManager);
                return (
                  <div key={e.sessionId} className="usage-row">
                    <div className="usage-row-left">
                      <span className="usage-dot" style={{ background: p.varColor }} />
                      <span className="usage-row-name">{e.sessionName}</span>
                    </div>
                    <span className="usage-row-val">
                      ${e.spendUsd.toFixed(2)} · {(e.tokens / 1000).toFixed(0)}k
                    </span>
                  </div>
                );
              })
          )}
        </div>
      </details>
    </aside>
  );
}
