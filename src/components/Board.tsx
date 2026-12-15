import React, { useState } from 'react';
import type { AgentView } from '../../shared/types.ts';
import { formatRelativeAge } from '../chatItems.ts';
import { Badge, BadgeAperture, Icon, badgeFor } from './icons.tsx';
import { stateLabel } from './StateDot.tsx';
import { StepLine } from './StepLine.tsx';
import {
  canArchiveAgent,
  isDoneAgent,
  isNeedsAttentionAgent,
  isWorkingAgent,
  rowActionFor,
} from './sidebarGroups.ts';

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

function managerFirst(list: AgentView[]): AgentView[] {
  return [...list].sort((a, b) => {
    if (a.isManager && !b.isManager) return -1;
    if (!a.isManager && b.isManager) return 1;
    return 0;
  });
}

export interface BoardProps {
  sessions: AgentView[];
  selectedId: string;
  sweepingIds?: Set<string>;
  onSelect: (id: string) => void;
  onMarkDone: (id: string, done: boolean) => void;
  onArchiveDone: () => void;
  onArchiveSession?: (id: string, archived: boolean) => void;
}

export function Board({
  sessions,
  selectedId,
  sweepingIds,
  onSelect,
  onMarkDone,
  onArchiveDone,
  onArchiveSession,
}: BoardProps) {
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const needs = managerFirst(sessions.filter((s) => isNeedsAttentionAgent(s)));
  const working = managerFirst(
    sessions.filter((s) => !isNeedsAttentionAgent(s) && !isDoneAgent(s) && isWorkingAgent(s)),
  );
  const idle = managerFirst(
    sessions.filter((s) => !isNeedsAttentionAgent(s) && !isWorkingAgent(s) && !isDoneAgent(s)),
  );
  const done = managerFirst(
    sessions.filter((s) => !isNeedsAttentionAgent(s) && !isWorkingAgent(s) && isDoneAgent(s)),
  );

  const cols: Array<{ key: 'working' | 'needs' | 'idle' | 'done'; title: string; items: AgentView[] }> = [
    { key: 'working', title: 'Working', items: working },
    { key: 'needs', title: 'Needs you', items: needs },
    { key: 'idle', title: 'Idle', items: idle },
    { key: 'done', title: 'Done', items: done },
  ];

  const archivableDone = done.filter((s) => !s.archived && canArchiveAgent(s));

  const handleDragOver = (e: React.DragEvent, colKey: string) => {
    if (colKey === 'done' || colKey === 'idle' || colKey === 'working' || colKey === 'needs') {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (dragOverCol !== colKey) setDragOverCol(colKey);
    }
  };

  const handleDrop = (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    setDragOverCol(null);
    const id = e.dataTransfer.getData('text/plain');
    if (!id) return;
    const dragged = sessions.find((s) => s.id === id);
    if (!dragged || dragged.isManager || dragged.archived) return;
    if (colKey === 'done') {
      if (!isDoneAgent(dragged)) onMarkDone(id, true);
    } else if (isDoneAgent(dragged)) {
      onMarkDone(id, false);
    }
  };

  return (
    <div className="board-wrap">
      {cols.map((col) => (
        <section
          key={col.key}
          data-board-col={col.key}
          aria-label={col.title}
          className={`board-col${dragOverCol === col.key ? ' drag-over' : ''}`}
          onDragOver={(e) => handleDragOver(e, col.key)}
          onDragLeave={() => setDragOverCol((c) => (c === col.key ? null : c))}
          onDrop={(e) => handleDrop(e, col.key)}
        >
          <div className="side-group-label board-col-head">
            <span className="side-group-title">{col.title}</span>
            <span className="side-group-dots" aria-hidden="true" />
            <span className="side-group-count tabular">{col.items.length}</span>
          </div>

          <div className="board-rows">
            {col.items.length === 0 ? (
              <div className="board-empty">
                {col.key === 'done' ? 'Drag workers here to mark Done' : 'No agents'}
              </div>
            ) : (
              col.items.map((s) => {
                const isSelected = selectedId === s.id;
                const isSweep = sweepingIds?.has(s.id) ?? false;
                const action = onArchiveSession ? rowActionFor(s) : null;
                const badge = badgeFor(s.id, s.isManager);
                const workingNow = isWorkingAgent(s);
                const showStep = workingNow || isNeedsAttentionAgent(s);
                const statusText =
                  !s.isManager && s.repoName ? `${stateLabel(s)} · ${s.repoName}` : stateLabel(s);

                return (
                  <button
                    key={s.id}
                    type="button"
                    draggable={!s.isManager && !s.archived}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', s.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    className={`row board-row${isSelected ? ' selected' : ''}${s.archived ? ' is-archived' : ''}${isSweep ? ' sweep' : ''}${action ? ' has-action' : ''}`}
                    onClick={() => onSelect(s.id)}
                  >
                    <div className="badge-cell">
                      {isSelected && <BadgeAperture hourPos={badge.hour} />}
                      <Badge id={s.id} isManager={s.isManager} size={28} working={workingNow} />
                    </div>
                    <div className="row-body">
                      <div className="row-line1">
                        <span className="row-name">{s.name}</span>
                        <div className="row-right">
                          <span className="row-time tabular">{formatRelativeAge(s.updatedAt)}</span>
                          {action && onArchiveSession && (
                            <span
                              className="row-action"
                              role="button"
                              tabIndex={0}
                              title={action === 'restore' ? 'Restore session' : 'Archive session'}
                              aria-label={action === 'restore' ? 'Restore session' : 'Archive session'}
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
                      {showStep && <StepLine text={s.stepText} />}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {col.key === 'done' && archivableDone.length > 0 && (
            <div className="side-done-bar board-done-actions">
              {confirmArchive ? (
                <div className="side-done-confirm">
                  <button
                    type="button"
                    className="side-done-btn side-done-btn-danger"
                    onClick={() => {
                      onArchiveDone();
                      setConfirmArchive(false);
                    }}
                  >
                    Archive {archivableDone.length} Done
                  </button>
                  <button
                    type="button"
                    className="side-done-btn"
                    onClick={() => setConfirmArchive(false)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="side-done-btn side-done-trigger"
                  onClick={() => setConfirmArchive(true)}
                >
                  <Icon name="archive" size={14} />
                  <span>Close and archive Done ({archivableDone.length})</span>
                </button>
              )}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
