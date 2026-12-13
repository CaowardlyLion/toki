import React, { useMemo, useState } from 'react';
import type { Bulletin, ProjectItem, Question } from '../../shared/types.ts';
import { Icon } from './Icons.tsx';
import { Markdown, type MarkdownCallbacks } from './Markdown.tsx';
import { QuestionGroupForm } from './Questions.tsx';
import './bulletins.css';

function formatEasternDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-US', {
      timeZone: 'America/New_York',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    });
  } catch {
    return iso;
  }
}

function formatAgo(iso: string): string {
  const ms = Math.max(0, Date.now() - new Date(iso).getTime());
  if (ms < 60_000) return 'just now';
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

const GROUP_DOT_COLORS = [
  'var(--accent)',
  'var(--w-clay)',
  'var(--w-ochre)',
  'var(--w-sage)',
  'var(--w-teal)',
  'var(--w-plum)',
];

function projectDotColor(key: string, idx: number): string {
  if (key === 'other') return 'var(--muted)';
  return GROUP_DOT_COLORS[idx % GROUP_DOT_COLORS.length];
}

export function Bulletins({
  bulletins,
  projects,
  questions,
  selectedId,
  onSelect,
  onReply,
  onDismiss,
  onAnswerQuestionGroup,
  onDismissQuestion,
  onClose,
  callbacks,
}: {
  bulletins: Bulletin[];
  projects: ProjectItem[];
  questions: Question[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onReply: (bulletinId: string, text: string) => void;
  onDismiss: (bulletinId: string, dismissed: boolean) => void;
  onAnswerQuestionGroup: (
    groupKey: string,
    answers: Array<{ key: string; option: string | string[]; note?: string }>,
  ) => void;
  onDismissQuestion: (key: string) => void;
  onClose: () => void;
  callbacks: MarkdownCallbacks;
}) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [toggledUpdates, setToggledUpdates] = useState<Set<string>>(new Set());

  const activeBulletins = useMemo(
    () => bulletins.filter((b) => b.status === 'active'),
    [bulletins],
  );

  const openCount = useMemo(
    () => activeBulletins.filter((b) => b.state !== 'done').length,
    [activeBulletins],
  );

  const projectTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      map.set(p.id, p.title);
      map.set(p.title, p.title);
    }
    return map;
  }, [projects]);

  const grouped = useMemo(() => {
    const knownKeys = new Set<string>();
    const sections: Array<{ key: string; title: string; items: Bulletin[] }> = [];

    for (const p of projects) {
      knownKeys.add(p.id);
      knownKeys.add(p.title);
      const items = activeBulletins.filter(
        (b) => b.state !== 'done' && (b.project === p.id || b.project === p.title),
      );
      if (items.length > 0) sections.push({ key: p.id, title: p.title, items });
    }

    const other = activeBulletins.filter(
      (b) => b.state !== 'done' && (!b.project || !knownKeys.has(b.project)),
    );
    if (other.length > 0) sections.push({ key: 'other', title: 'Other', items: other });

    const done = activeBulletins.filter((b) => b.state === 'done');
    return { sections, done };
  }, [activeBulletins, projects]);

  const current =
    activeBulletins.find((b) => b.id === selectedId) ??
    grouped.sections[0]?.items[0] ??
    grouped.done[0] ??
    null;

  const linkedQuestionGroups = useMemo(() => {
    if (!current) return [];
    const directGroupKeys = new Set(
      questions
        .filter((q) => q.status === 'open' && q.bulletinId === current.id)
        .map((q) => q.groupKey),
    );
    const map = new Map<string, Question[]>();
    for (const q of questions) {
      if (q.status === 'open' && directGroupKeys.has(q.groupKey)) {
        const arr = map.get(q.groupKey) ?? [];
        arr.push(q);
        map.set(q.groupKey, arr);
      }
    }
    return Array.from(map.entries());
  }, [current, questions]);

  const sendReply = () => {
    if (!current || !replyText.trim()) return;
    onReply(current.id, replyText.trim());
    setReplyText('');
    setReplyOpen(false);
  };

  return (
    <div className="bulletins-screen">
      {/* Top editorial bar: Didot 30px heading left, N active + close right */}
      <div className="bulletins-topbar">
        <h1 className="bulletins-heading">Bulletins</h1>
        <div className="bulletins-topbar-right">
          <span className="bulletins-active-count tabular">{openCount} active</span>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close bulletins"
            title="Return to chat"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      </div>

      <div className="bulletins-body">
        <nav className="bulletins-list-col" aria-label="Bulletins list">
          {grouped.sections.map((sec, secIdx) => (
            <div key={sec.key} className="bulletin-group">
              <div className="bulletin-group-head">
                <span
                  className="bulletin-group-dot"
                  style={{ '--dot-color': projectDotColor(sec.key, secIdx) } as React.CSSProperties}
                  aria-hidden="true"
                />
                <span className="bulletin-group-name">{sec.title}</span>
                <span className="bulletin-group-count tabular">{sec.items.length}</span>
              </div>
              {sec.items.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`bulletin-list-item${current?.id === b.id ? ' selected' : ''}`}
                  onClick={() => {
                    onSelect(b.id);
                    setReplyOpen(false);
                  }}
                >
                  <div className="bulletin-item-title">{b.title}</div>
                  <div className="bulletin-item-meta">
                    <span>{formatAgo(b.updatedAt)}</span>
                    {b.looksFinished && <span className="bulletin-item-hint">· looks finished</span>}
                  </div>
                </button>
              ))}
            </div>
          ))}

          {grouped.done.length > 0 && (
            <details className="bulletin-done-group">
              <summary className="bulletin-group-head" style={{ cursor: 'pointer' }}>
                <span
                  className="bulletin-group-dot"
                  style={{ '--dot-color': 'var(--w-sage)' } as React.CSSProperties}
                  aria-hidden="true"
                />
                <span className="bulletin-group-name">Done</span>
                <span className="bulletin-group-count tabular">{grouped.done.length}</span>
              </summary>
              {grouped.done.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`bulletin-list-item${current?.id === b.id ? ' selected' : ''}`}
                  onClick={() => {
                    onSelect(b.id);
                    setReplyOpen(false);
                  }}
                >
                  <div className="bulletin-item-title">{b.title}</div>
                  <div className="bulletin-item-meta">
                    <span>{formatAgo(b.updatedAt)}</span>
                  </div>
                </button>
              ))}
            </details>
          )}

          {activeBulletins.length === 0 && (
            <div className="dropdown-empty">No active bulletins</div>
          )}
        </nav>

        <div className="bulletins-reader-wrap">
          {current ? (
            <article className="bulletins-reader">
              {current.project && (
                <div className="bulletin-project-label">
                  {projectTitleById.get(current.project) ?? current.project}
                </div>
              )}

              <h2 className="bulletin-title">{current.title}</h2>

              <div className="bulletin-meta-row">
                <span className="bulletin-age tabular">{formatAgo(current.updatedAt)}</span>
                <div className="bulletin-meta-actions">
                  <button
                    type="button"
                    className={`icon-btn${replyOpen ? ' active' : ''}`}
                    title="Reply to manager & dismiss"
                    aria-label="Reply to bulletin"
                    onClick={() => setReplyOpen((v) => !v)}
                  >
                    <Icon name="reply" size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Dismiss bulletin"
                    aria-label="Dismiss bulletin"
                    onClick={() => onDismiss(current.id, true)}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              </div>

              {replyOpen && (
                <div className="bulletin-reply-box">
                  <span className="section-label">Reply to manager &amp; dismiss</span>
                  <textarea
                    className="field-textarea"
                    rows={3}
                    autoFocus
                    placeholder="Write a reply… (Enter sends, Shift+Enter newline, Esc closes)"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        setReplyOpen(false);
                      } else if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        sendReply();
                      }
                    }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="ghost small" onClick={() => setReplyOpen(false)}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="primary small"
                      disabled={!replyText.trim()}
                      onClick={sendReply}
                    >
                      Send &amp; dismiss
                    </button>
                  </div>
                </div>
              )}

              <div className="bulletin-summary">
                <Markdown text={current.summary} callbacks={callbacks} />
              </div>

              {current.links.length > 0 && (
                <div className="bulletin-links">
                  {current.links.map((l) => (
                    <a
                      key={l.url}
                      href={l.url}
                      target="_blank"
                      rel="noreferrer"
                      className="smart-link"
                      onClick={(e) => {
                        if (l.url.includes('bdocs.cbhq.net/d/')) {
                          e.preventDefault();
                          const slug = l.url.split('/d/')[1]?.split(/[/?#]/)[0];
                          if (slug) callbacks.onOpenBdoc?.(slug);
                        }
                      }}
                    >
                      <Icon name={l.url.includes('/pull/') ? 'pr' : 'doc'} size={12} />
                      <span>{l.label}</span>
                    </a>
                  ))}
                </div>
              )}

              {/* Inline interactive Question group(s) linked to this bulletin */}
              {linkedQuestionGroups.length > 0 && (
                <section className="bulletin-inline-questions" aria-label="Open questions">
                  <div className="bulletin-section-divider">
                    <span className="bulletin-section-dot" aria-hidden="true" />
                    <span>
                      {linkedQuestionGroups.reduce((acc, [, list]) => acc + list.length, 0)} open{' '}
                      {linkedQuestionGroups.reduce((acc, [, list]) => acc + list.length, 0) === 1
                        ? 'question'
                        : 'questions'}
                    </span>
                  </div>
                  {linkedQuestionGroups.map(([groupKey, members]) => (
                    <QuestionGroupForm
                      key={groupKey}
                      groupKey={groupKey}
                      members={members}
                      onAnswerGroup={onAnswerQuestionGroup}
                      onDismiss={onDismissQuestion}
                    />
                  ))}
                </section>
              )}

              {/* Hairline-separated updates */}
              <section className="bulletin-updates">
                <div className="bulletin-section-divider">
                  <span className="bulletin-section-dot" aria-hidden="true" />
                  <span>
                    {current.updates.length}{' '}
                    {current.updates.length === 1 ? 'update' : 'updates'}
                  </span>
                </div>
                {current.updates.map((upd, idx) => {
                  const defaultOpen = idx === 0;
                  const isOpen = defaultOpen ? !toggledUpdates.has(upd.id) : toggledUpdates.has(upd.id);
                  const firstLine = upd.body.split('\n')[0];
                  return (
                    <div key={upd.id} className="bulletin-update-item">
                      <button
                        type="button"
                        className={`bulletin-update-head${isOpen ? ' is-open' : ''}`}
                        onClick={() => {
                          setToggledUpdates((prev) => {
                            const next = new Set(prev);
                            if (next.has(upd.id)) next.delete(upd.id);
                            else next.add(upd.id);
                            return next;
                          });
                        }}
                      >
                        <span className="bulletin-update-date">{formatEasternDate(upd.at)}</span>
                        {!isOpen && <span className="bulletin-update-preview">{firstLine}</span>}
                        <Icon name="chevron" size={14} className="bulletin-update-chevron" />
                      </button>
                      {isOpen && (
                        <div className="bulletin-update-body">
                          <Markdown text={upd.body} callbacks={callbacks} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            </article>
          ) : (
            <div className="dropdown-empty" style={{ marginTop: 64 }}>
              Select a bulletin to read
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
