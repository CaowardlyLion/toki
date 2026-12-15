import { useMemo, useState } from 'react';
import type { BulletinView, ProjectItem, QuestionView } from '../../shared/types.ts';
import { bulletinLinkLabel } from '../../shared/bulletins.ts';
import { parseBdocUrl } from '../../shared/links.ts';
import { Art, Icon, SectionMark } from './icons.tsx';
import { Markdown, type MarkdownCallbacks } from './Markdown.tsx';
import { QuestionGroupForm } from './Questions.tsx';
import './bulletins.css';

export function formatBulletinReply(
  bulletin: Pick<BulletinView, 'id' | 'title'>,
  text: string,
): string {
  return `Reply to bulletin ${bulletin.id} (${bulletin.title}): ${text.trim()}`;
}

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

export interface BulletinsProps {
  bulletins: BulletinView[];
  projects: ProjectItem[];
  questions: QuestionView[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onReply?: (bulletinId: string, text: string, formatted: string) => Promise<void> | void;
  onSendToManager?: (formattedText: string) => Promise<void> | void;
  onDismiss: (bulletinId: string, dismissed: boolean) => Promise<void> | void;
  onAnswerQuestionGroup: (
    groupKey: string,
    answers: Array<{ key: string; option: string | string[]; note?: string }>,
  ) => void;
  onDismissQuestion: (key: string) => void;
  onClose: () => void;
  callbacks: MarkdownCallbacks;
}

export function Bulletins({
  bulletins,
  projects,
  questions,
  selectedId,
  onSelect,
  onReply,
  onSendToManager,
  onDismiss,
  onAnswerQuestionGroup,
  onDismissQuestion,
  onClose,
  callbacks,
}: BulletinsProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [replySentIds, setReplySentIds] = useState<Set<string>>(() => new Set());
  const [toggledUpdates, setToggledUpdates] = useState<Set<string>>(() => new Set());

  const activeBulletins = useMemo(
    () => bulletins.filter((b) => b.status === 'active'),
    [bulletins],
  );

  const dismissedBulletins = useMemo(
    () => bulletins.filter((b) => b.status === 'dismissed'),
    [bulletins],
  );

  // Header active count counts ALL status === 'active' bulletins regardless of b.state
  const activeCount = activeBulletins.length;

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
    const sections: Array<{ key: string; title: string; items: BulletinView[] }> = [];

    for (const p of projects) {
      knownKeys.add(p.id);
      knownKeys.add(p.title);
      const items = activeBulletins.filter(
        (b) => b.project === p.id || b.project === p.title,
      );
      if (items.length > 0) sections.push({ key: p.id, title: p.title, items });
    }

    const other = activeBulletins.filter(
      (b) => !b.project || !knownKeys.has(b.project),
    );
    if (other.length > 0) sections.push({ key: 'other', title: 'Other', items: other });

    return { sections, done: dismissedBulletins };
  }, [activeBulletins, dismissedBulletins, projects]);

  const orderedActive = useMemo(
    () => grouped.sections.flatMap((s) => s.items),
    [grouped.sections],
  );

  const current =
    bulletins.find((b) => b.id === selectedId) ??
    orderedActive[0] ??
    grouped.done[0] ??
    null;

  const linkedQuestionGroups = useMemo(() => {
    if (!current) return [];
    const directGroupKeys = new Set(
      questions
        .filter((q) => q.status === 'open' && q.bulletinId === current.id)
        .map((q) => q.groupKey),
    );
    const map = new Map<string, QuestionView[]>();
    for (const q of questions) {
      if (q.status === 'open' && directGroupKeys.has(q.groupKey)) {
        const arr = map.get(q.groupKey) ?? [];
        arr.push(q);
        map.set(q.groupKey, arr);
      }
    }
    return Array.from(map.entries());
  }, [current, questions]);

  const findNextActiveId = (dismissingId: string): string | null => {
    const idx = orderedActive.findIndex((b) => b.id === dismissingId);
    const remaining = orderedActive.filter((b) => b.id !== dismissingId);
    if (remaining.length === 0) return null;
    if (idx === -1) return remaining[0].id;
    return remaining[Math.min(idx, remaining.length - 1)]?.id ?? null;
  };

  const selectBulletin = (id: string) => {
    onSelect(id);
    setReplyOpen(false);
    setReplyError(null);
  };

  const handleDismiss = async (bulletin: BulletinView) => {
    const nextId = findNextActiveId(bulletin.id);
    await onDismiss(bulletin.id, true);
    setReplyOpen(false);
    setReplyError(null);
    if (nextId) {
      onSelect(nextId);
    }
  };

  const handleRestore = async (bulletin: BulletinView) => {
    await onDismiss(bulletin.id, false);
    onSelect(bulletin.id);
  };

  const sendReply = async () => {
    if (!current || replyBusy) return;
    const trimmed = replyText.trim();
    if (!trimmed) return;

    const formatted = formatBulletinReply(current, trimmed);
    const alreadySent = Boolean(current.replySent) || replySentIds.has(current.id);
    const nextId = findNextActiveId(current.id);

    setReplyBusy(true);
    setReplyError(null);

    try {
      if (onSendToManager) {
        if (!alreadySent) {
          await onSendToManager(formatted);
          setReplySentIds((prev) => new Set(prev).add(current.id));
        }
        await onDismiss(current.id, true);
      } else if (onReply) {
        if (!alreadySent) {
          await onReply(current.id, trimmed, formatted);
          setReplySentIds((prev) => new Set(prev).add(current.id));
        } else {
          await onDismiss(current.id, true);
        }
      }

      setReplySentIds((prev) => {
        if (!prev.has(current.id)) return prev;
        const next = new Set(prev);
        next.delete(current.id);
        return next;
      });
      setReplyText('');
      setReplyOpen(false);
      if (nextId) {
        onSelect(nextId);
      }
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : 'Failed to send reply. Please try again.');
    } finally {
      setReplyBusy(false);
    }
  };

  const readerSummary = current ? current.summary || current.body || '' : '';
  const openQuestionCount = linkedQuestionGroups.reduce((acc, [, list]) => acc + list.length, 0);

  return (
    <div className="bulletins">
      <Art name="bulletins-right" className="b-margin-art" />

      <nav className="b-list" aria-label="Bulletins list">
        <div className="b-list-head">
          <h1 className="b-heading">Bulletins</h1>
          <div className="b-list-head-right">
            <span className="b-active-count tabular">{activeCount} active</span>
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

        {grouped.sections.map((sec) => (
          <div key={sec.key} className="b-group">
            <div className="b-group-head">
              <SectionMark />
              <span className="b-group-name">{sec.title}</span>
              <span className="b-group-count tabular">{sec.items.length}</span>
            </div>
            {sec.items.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`b-row${current?.id === b.id ? ' selected' : ''}`}
                onClick={() => selectBulletin(b.id)}
              >
                <div className="b-row-title">{b.title}</div>
                <div className="b-row-meta">
                  <span>{formatAgo(b.updatedAt)}</span>
                  {b.looksFinished && <span className="b-row-hint">· looks finished</span>}
                </div>
              </button>
            ))}
          </div>
        ))}

        {activeBulletins.length === 0 && grouped.done.length > 0 && (
          <div className="b-list-empty">No active bulletins.</div>
        )}

        {grouped.done.length > 0 && (
          <details className="b-done-group" open={current?.status === 'dismissed' || activeBulletins.length === 0}>
            <summary className="b-group-head b-done-summary">
              <SectionMark />
              <span className="b-group-name">Done</span>
              <span className="b-group-count tabular">{grouped.done.length}</span>
              <Icon name="chevron" size={14} className="b-done-chevron" />
            </summary>
            <div className="b-done-list">
              {grouped.done.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`b-row b-row-done${current?.id === b.id ? ' selected' : ''}`}
                  onClick={() => selectBulletin(b.id)}
                >
                  <div className="b-row-title">{b.title}</div>
                  <div className="b-row-meta">
                    <span>{formatAgo(b.updatedAt)}</span>
                  </div>
                </button>
              ))}
            </div>
          </details>
        )}
      </nav>

      <div className="b-reader-wrap">
        {current ? (
          <article className="b-reader">
            {current.project && (
              <div className="b-project-label">
                {projectTitleById.get(current.project) ?? current.project}
              </div>
            )}

            <h2 className="b-title">{current.title}</h2>

            <div className="b-meta-row">
              <span className="b-age tabular">
                {formatAgo(current.updatedAt)}
                {current.status === 'dismissed' ? ' · Done' : ''}
              </span>
              <div className="b-meta-actions">
                {current.status === 'dismissed' ? (
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => void handleRestore(current)}
                  >
                    <Icon name="restore" size={14} />
                    <span>Restore</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className={`icon-btn${replyOpen ? ' active' : ''}`}
                      title="Reply to manager & dismiss"
                      aria-label="Reply to bulletin"
                      onClick={() => {
                        setReplyOpen((v) => !v);
                        setReplyError(null);
                      }}
                    >
                      <Icon name="reply" size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Dismiss bulletin"
                      aria-label="Dismiss bulletin"
                      onClick={() => void handleDismiss(current)}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {replyOpen && current.status === 'active' && (
              <div className="b-reply-box">
                <span className="section-label">Reply to manager &amp; dismiss</span>
                <textarea
                  className="field-textarea"
                  rows={3}
                  autoFocus
                  disabled={replyBusy}
                  placeholder="Write a reply… (Enter sends, Shift+Enter newline, Esc closes)"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setReplyOpen(false);
                      setReplyError(null);
                    } else if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendReply();
                    }
                  }}
                />
                {replyError && (
                  <div className="b-reply-error" role="alert">
                    {replyError}
                  </div>
                )}
                <div className="b-reply-actions">
                  <button
                    type="button"
                    className="ghost small"
                    disabled={replyBusy}
                    onClick={() => {
                      setReplyOpen(false);
                      setReplyError(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="primary small"
                    disabled={!replyText.trim() || replyBusy}
                    onClick={() => void sendReply()}
                  >
                    {replyBusy ? 'Sending…' : replyError ? 'Retry' : 'Send & dismiss'}
                  </button>
                </div>
              </div>
            )}

            {readerSummary && (
              <div className="b-summary">
                <Markdown text={readerSummary} callbacks={callbacks} />
              </div>
            )}

            {current.links.length > 0 && (
              <div className="b-links">
                {current.links.map((url) => {
                  const label = bulletinLinkLabel(url);
                  const bdoc = parseBdocUrl(url);
                  const isPr = /\/pull\/\d+/i.test(url);
                  return (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="b-link"
                      onClick={(e) => {
                        if (bdoc && callbacks.onOpenBdoc) {
                          e.preventDefault();
                          callbacks.onOpenBdoc(
                            bdoc.slug,
                            bdoc.version !== undefined ? String(bdoc.version) : undefined,
                          );
                        }
                      }}
                    >
                      <Icon name={isPr ? 'pr' : 'bulletin'} size={14} />
                      <span>{label}</span>
                    </a>
                  );
                })}
              </div>
            )}

            {current.imagePaths && current.imagePaths.length > 0 && (
              <div className="b-images">
                {current.imagePaths.map((src) => (
                  <button
                    key={src}
                    type="button"
                    className="b-image-btn"
                    onClick={() => callbacks.onOpenImage?.(src, current.title)}
                  >
                    <img src={src} alt={current.title} />
                  </button>
                ))}
              </div>
            )}

            {linkedQuestionGroups.length > 0 && (
              <section className="b-inline-questions" aria-label="Open questions">
                <div className="b-section-divider">
                  <SectionMark />
                  <span>
                    {openQuestionCount} open {openQuestionCount === 1 ? 'question' : 'questions'}
                  </span>
                </div>
                {linkedQuestionGroups.map(([groupKey, members]) => (
                  <QuestionGroupForm
                    key={groupKey}
                    groupKey={groupKey}
                    members={members}
                    callbacks={callbacks}
                    hideBulletinLink
                    onAnswerGroup={onAnswerQuestionGroup}
                    onDismiss={onDismissQuestion}
                  />
                ))}
              </section>
            )}

            {current.updates.length > 0 && (
              <section className="b-updates">
                <div className="b-section-divider">
                  <SectionMark />
                  <span>
                    {current.updates.length}{' '}
                    {current.updates.length === 1 ? 'update' : 'updates'}
                  </span>
                </div>
                {current.updates.map((upd, idx) => {
                  const defaultOpen = idx === 0;
                  const isOpen = defaultOpen
                    ? !toggledUpdates.has(upd.id)
                    : toggledUpdates.has(upd.id);
                  const firstLine = upd.body.split('\n')[0] ?? '';
                  return (
                    <div key={upd.id} className="b-update-item">
                      <button
                        type="button"
                        className={`b-update-head${isOpen ? ' is-open' : ''}`}
                        aria-expanded={isOpen}
                        onClick={() => {
                          setToggledUpdates((prev) => {
                            const next = new Set(prev);
                            if (next.has(upd.id)) next.delete(upd.id);
                            else next.add(upd.id);
                            return next;
                          });
                        }}
                      >
                        <span className="b-update-date">{formatEasternDate(upd.at)}</span>
                        {!isOpen && <span className="b-update-preview">{firstLine}</span>}
                        <Icon name="chevron" size={14} className="b-update-chevron" />
                      </button>
                      {isOpen && (
                        <div className="b-update-body">
                          <Markdown text={upd.body} callbacks={callbacks} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            )}
          </article>
        ) : (
          <div className="empty b-empty">
            <Art name="bulletins" />
            <h3 className="empty-title">No bulletins yet.</h3>
            <p className="empty-note">
              The manager posts ongoing project summaries and updates here.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
