import React, { useMemo, useRef, useState } from 'react';
import type { BulletinView, QuestionView } from '../../shared/types.ts';
import { tokiClient } from '../api.ts';
import { AnchoredDropdown } from './AnchoredDropdown.tsx';
import { Art, Icon, OptionArt, SectionMark } from './icons.tsx';
import { Markdown, type MarkdownCallbacks } from './Markdown.tsx';
import './questions.css';

const EMPTY_CALLBACKS: MarkdownCallbacks = { sessions: [] };

function closedQuestionStatusText(q: QuestionView): string {
  switch (q.status) {
    case 'answered':
      return Array.isArray(q.answer) ? q.answer.join(', ') : (q.answer ?? 'Answered');
    case 'dismissed':
      return 'Dismissed';
    case 'replaced':
      return 'Replaced';
    case 'withdrawn':
      return 'Withdrawn';
    case 'superseded':
      return 'Superseded';
    default:
      return q.status;
  }
}

export interface QuestionGroupFormProps {
  groupKey: string;
  members: QuestionView[];
  bulletins?: BulletinView[];
  callbacks?: MarkdownCallbacks;
  hideBulletinLink?: boolean;
  onAnswerGroup: (
    groupKey: string,
    answers: Array<{ key: string; option: string | string[]; note?: string }>,
  ) => void;
  onDismiss: (key: string) => void;
}

export function QuestionGroupForm({
  groupKey,
  members,
  bulletins,
  callbacks,
  hideBulletinLink = false,
  onAnswerGroup,
  onDismiss,
}: QuestionGroupFormProps) {
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const optionRefs = useRef<Record<string, Array<HTMLButtonElement | null>>>({});

  const mdCallbacks = callbacks ?? EMPTY_CALLBACKS;

  const bulletinById = useMemo(() => {
    const map = new Map<string, BulletinView>();
    for (const b of bulletins ?? []) {
      map.set(b.id, b);
    }
    return map;
  }, [bulletins]);

  const toggleOption = (q: QuestionView, label: string) => {
    setSelections((prev) => {
      const cur = prev[q.key] ?? [];
      if (q.multiSelect) {
        const next = cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label];
        return { ...prev, [q.key]: next };
      }
      return { ...prev, [q.key]: cur[0] === label ? [] : [label] };
    });
  };

  const isQuestionAnswered = (q: QuestionView): boolean => {
    const sel = selections[q.key] ?? [];
    const note = (notes[q.key] ?? '').trim();
    return sel.length > 0 || note.length > 0;
  };

  const allReady = members.every(isQuestionAnswered);

  const submitGroup = () => {
    if (!allReady) return;
    const payload = members.map((q) => {
      const sel = selections[q.key] ?? [];
      const note = (notes[q.key] ?? '').trim();
      if (sel.length === 0) {
        return { key: q.key, option: note };
      }
      return {
        key: q.key,
        option: q.multiSelect ? sel : sel[0],
        note: note || undefined,
      };
    });
    onAnswerGroup(groupKey, payload);
  };

  return (
    <div className="q-group">
      {members.map((q) => {
        const sel = selections[q.key] ?? [];
        const note = notes[q.key] ?? '';
        const hasSel = sel.length > 0 && q.options.some((o) => o.label === sel[0]);
        const linkedBulletin =
          !hideBulletinLink && q.bulletinId ? bulletinById.get(q.bulletinId) : undefined;
        const bulletinText = linkedBulletin
          ? linkedBulletin.summary || linkedBulletin.body || ''
          : '';

        return (
          <div key={q.key} className="q-item">
            <div className="q-head-block">
              <div className="q-question">
                <Markdown text={q.question} callbacks={mdCallbacks} />
              </div>

              {q.context && (
                <div className="q-context">
                  <Markdown text={q.context} callbacks={mdCallbacks} />
                </div>
              )}

              {linkedBulletin && (
                <details className="q-bulletin">
                  <summary className="q-bulletin-summary">
                    <Icon name="bulletin" size={14} />
                    <span className="q-bulletin-title">{linkedBulletin.title}</span>
                    <Icon name="chevron" size={14} className="q-bulletin-chevron" />
                  </summary>
                  <div className="q-bulletin-body">
                    {bulletinText && (
                      <Markdown text={bulletinText} callbacks={mdCallbacks} />
                    )}
                    {linkedBulletin.updates[0]?.body && (
                      <div className="q-bulletin-latest">
                        <Markdown text={linkedBulletin.updates[0].body} callbacks={mdCallbacks} />
                      </div>
                    )}
                    {mdCallbacks.onOpenBulletin && (
                      <button
                        type="button"
                        className="q-bulletin-open"
                        onClick={() => mdCallbacks.onOpenBulletin?.(linkedBulletin.id)}
                      >
                        Open bulletin
                      </button>
                    )}
                  </div>
                </details>
              )}

              {q.multiSelect && (
                <div className="q-subhint">Choose any that apply</div>
              )}
            </div>

            {q.options.length > 0 && (
              <div
                className="q-options"
                role={q.multiSelect ? 'group' : 'radiogroup'}
                aria-label={q.question}
                onKeyDown={(e) => {
                  if (q.multiSelect) return;
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (q.options.length === 0) return;
                    const refs = optionRefs.current[q.key] ?? [];
                    const focusedIdx = refs.findIndex((el) => el === document.activeElement);
                    const selIdx = q.options.findIndex((o) => o.label === sel[0]);
                    const curIdx = focusedIdx !== -1 ? focusedIdx : selIdx;
                    const delta = e.key === 'ArrowDown' ? 1 : -1;
                    const nextIdx =
                      curIdx === -1
                        ? delta > 0
                          ? 0
                          : q.options.length - 1
                        : (curIdx + delta + q.options.length) % q.options.length;
                    const nextOption = q.options[nextIdx];
                    if (!nextOption) return;
                    setSelections((prev) => ({
                      ...prev,
                      [q.key]: [nextOption.label],
                    }));
                    refs[nextIdx]?.focus();
                  }
                }}
              >
                {q.options.map((opt, idx) => {
                  const isSelected = sel.includes(opt.label);
                  const tabIndex = q.multiSelect
                    ? 0
                    : isSelected || (!hasSel && idx === 0)
                      ? 0
                      : -1;
                  return (
                    <button
                      key={opt.label}
                      ref={(el) => {
                        if (!optionRefs.current[q.key]) {
                          optionRefs.current[q.key] = [];
                        }
                        optionRefs.current[q.key][idx] = el;
                      }}
                      type="button"
                      role={q.multiSelect ? 'checkbox' : 'radio'}
                      aria-checked={isSelected}
                      tabIndex={tabIndex}
                      className={`q-option${isSelected ? ' selected' : ''}${q.multiSelect ? ' is-multi' : ''}`}
                      onClick={() => toggleOption(q, opt.label)}
                    >
                      <OptionArt selected={isSelected} index={idx} />
                      {q.multiSelect && (
                        <span className="q-option-box" aria-hidden="true">
                          {isSelected && <Icon name="check" size={14} />}
                        </span>
                      )}
                      <div className="q-option-body">
                        <div className="q-option-label-row">
                          <span className="q-option-label">{opt.label}</span>
                          {opt.recommended && (
                            <span className="q-option-rec">Recommended</span>
                          )}
                        </div>
                        {opt.detail && (
                          <div className="q-option-detail">
                            <Markdown text={opt.detail} callbacks={mdCallbacks} />
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="q-answer-wrap">
              <div className="q-answer">
                <textarea
                  className="q-answer-input"
                  rows={1}
                  maxLength={8000}
                  placeholder={
                    sel.length > 0
                      ? 'Optional note…'
                      : 'Or write a custom answer… (⌘Enter to submit)'
                  }
                  value={note}
                  onChange={(e) =>
                    setNotes((prev) => ({ ...prev, [q.key]: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && allReady) {
                      e.preventDefault();
                      submitGroup();
                    }
                  }}
                />
              </div>
            </div>
          </div>
        );
      })}

      <div className="q-actions">
        <button
          type="button"
          className="ghost small"
          onClick={() => members.forEach((m) => onDismiss(m.key))}
        >
          Dismiss
        </button>
        <button
          type="button"
          className="primary small"
          disabled={!allReady}
          onClick={submitGroup}
        >
          Submit{members.length > 1 ? ` (${members.length})` : ''}
        </button>
      </div>
    </div>
  );
}

export interface QuestionsProps {
  open: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  inline?: boolean;
  questions: QuestionView[];
  bulletins?: BulletinView[];
  callbacks?: MarkdownCallbacks;
  onAnswerGroup: (
    groupKey: string,
    answers: Array<{ key: string; option: string | string[]; note?: string }>,
  ) => void;
  onDismiss: (key: string) => void;
  onClose: () => void;
}

export function Questions({
  open,
  anchorRef,
  inline = false,
  questions,
  bulletins,
  callbacks,
  onAnswerGroup,
  onDismiss,
  onClose,
}: QuestionsProps) {
  const mdCallbacks = callbacks ?? EMPTY_CALLBACKS;
  const resolvedBulletins = bulletins ?? tokiClient.getState().bulletins;

  const openQuestions = useMemo(
    () => questions.filter((q) => q.status === 'open'),
    [questions],
  );
  const closedQuestions = useMemo(
    () => questions.filter((q) => q.status !== 'open'),
    [questions],
  );

  const groups = useMemo(() => {
    const map = new Map<string, QuestionView[]>();
    for (const q of openQuestions) {
      const list = map.get(q.groupKey) ?? [];
      list.push(q);
      map.set(q.groupKey, list);
    }
    return Array.from(map.entries());
  }, [openQuestions]);

  return (
    <AnchoredDropdown
      open={open}
      anchorRef={anchorRef}
      inline={inline}
      ariaLabel="Questions"
      className="questions-dropdown"
      onClose={onClose}
    >
      <div className="q-head">
        <div className="q-head-left">
          <Art name="question" className="q-head-art" />
          <h2 className="q-head-title">Questions</h2>
        </div>
        <div className="q-head-right">
          <span className="q-head-count tabular">{openQuestions.length} open</span>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close questions"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      </div>

      <div className="q-body">
        {groups.length === 0 ? (
          <div className="empty">
            <Art name="questions" />
            <h3 className="empty-title">No open questions.</h3>
            <p className="empty-note">
              The manager asks here when it needs a decision from you.
            </p>
          </div>
        ) : (
          groups.map(([groupKey, members]) => (
            <QuestionGroupForm
              key={groupKey}
              groupKey={groupKey}
              members={members}
              bulletins={resolvedBulletins}
              callbacks={mdCallbacks}
              onAnswerGroup={onAnswerGroup}
              onDismiss={onDismiss}
            />
          ))
        )}
      </div>

      {closedQuestions.length > 0 && (
        <div className="q-footer">
          <details className="q-closed">
            <summary className="q-closed-summary">
              <span className="q-closed-left">
                <SectionMark />
                <span>Recently closed</span>
                <span className="q-closed-count tabular">{closedQuestions.length}</span>
              </span>
              <span className="q-closed-rule" aria-hidden="true" />
              <Icon name="chevron" size={14} className="q-closed-chevron" />
            </summary>
            <div className="q-closed-list">
              {closedQuestions.map((q) => (
                <div key={q.key} className="q-closed-item">
                  <div className="q-closed-question">
                    <Markdown text={q.question} callbacks={mdCallbacks} />
                  </div>
                  <div className={`q-closed-status q-status-${q.status}`}>
                    {closedQuestionStatusText(q)}
                  </div>
                  {q.note && <div className="q-closed-note">{q.note}</div>}
                </div>
              ))}
            </div>
          </details>
        </div>
      )}
    </AnchoredDropdown>
  );
}
