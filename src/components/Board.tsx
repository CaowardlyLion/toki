import React, { useState } from 'react';
import type { AgentSession } from '../../shared/types.ts';
import { Badge, Icon } from './Icons.tsx';
import { stateLabel } from './StateDot.tsx';

export function Board({
  sessions,
  selectedId,
  onSelect,
  onMarkDone,
  onArchiveDone,
}: {
  sessions: AgentSession[];
  selectedId: string;
  onSelect: (id: string) => void;
  onMarkDone: (id: string, done: boolean) => void;
  onArchiveDone: () => void;
}) {
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const nonArchived = sessions.filter((s) => !s.archived);
  const needs = nonArchived.filter((s) => !s.isManager && (s.state === 'needs_attention' || s.state === 'error'));
  const active = nonArchived.filter(
    (s) => !s.isManager && s.state !== 'needs_attention' && s.state !== 'error' && !s.done && s.state !== 'done',
  );
  const done = nonArchived.filter((s) => !s.isManager && (s.done || s.state === 'done'));

  const cols = [
    { key: 'needs', title: 'NEEDS YOU', items: needs },
    { key: 'active', title: 'IN PROGRESS', items: active },
    { key: 'done', title: 'DONE', items: done },
  ];

  const archivableDone = done.filter((s) => !s.isManager && s.state !== 'working');

  return (
    <div className="board-wrap">
      {cols.map((col) => (
        <div
          key={col.key}
          className={`board-col${dragOverCol === col.key ? ' drag-over' : ''}`}
          onDragOver={(e) => {
            if (col.key === 'done' || col.key === 'active') {
              e.preventDefault();
              setDragOverCol(col.key);
            }
          }}
          onDragLeave={() => setDragOverCol((c) => (c === col.key ? null : c))}
          onDrop={(e) => {
            e.preventDefault();
            setDragOverCol(null);
            const id = e.dataTransfer.getData('text/plain');
            if (!id) return;
            if (col.key === 'done') onMarkDone(id, true);
            else if (col.key === 'active') onMarkDone(id, false);
          }}
        >
          <div className="board-col-head">
            <span className="board-col-title">{col.title}</span>
            <span className="side-group-dots" aria-hidden="true" />
            <span className="side-group-count tabular">{col.items.length}</span>
          </div>
          <div className="board-cards">
            {col.items.length === 0 ? (
              <div className="board-empty">
                {col.key === 'done' ? 'Drag cards here to mark Done' : 'No agents are here.'}
              </div>
            ) : (
              col.items.map((s) => (
                <div
                  key={s.id}
                  draggable={!s.isManager}
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', s.id)}
                  className={`board-card${selectedId === s.id ? ' selected' : ''}`}
                  onClick={() => onSelect(s.id)}
                >
                  <div className="board-card-top">
                    <Badge
                      id={s.id}
                      isManager={s.isManager}
                      size={20}
                      working={s.state === 'working' || (Boolean(s.compacting) && !s.done)}
                    />
                    <span className="board-card-name">{s.name}</span>
                  </div>
                  <div className="board-card-meta">
                    <span className="board-card-state">{stateLabel(s)}</span>
                    {s.repoName && <span className="board-card-repo">{s.repoName}</span>}
                  </div>
                </div>
              ))
            )}
          </div>
          {col.key === 'done' && archivableDone.length > 0 && (
            <div className="board-done-actions">
              {confirmArchive ? (
                <div className="board-confirm-row">
                  <button
                    type="button"
                    className="board-btn board-btn-danger"
                    onClick={() => {
                      onArchiveDone();
                      setConfirmArchive(false);
                    }}
                  >
                    Confirm ({archivableDone.length})
                  </button>
                  <button
                    type="button"
                    className="board-btn"
                    onClick={() => setConfirmArchive(false)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="board-btn board-archive-done"
                  onClick={() => setConfirmArchive(true)}
                >
                  <Icon name="archive" size={13} />
                  Close and archive Done ({archivableDone.length})
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
