import React, { useMemo, useState } from 'react';
import type { Question } from '../../shared/types.ts';
import { AnchoredDropdown } from './AnchoredDropdown.tsx';
import { Icon, OptionArt, QuestionsEmptyEmblem, QuestionsHeadBadge } from './Icons.tsx';
import './questions.css';

export function QuestionGroupForm({
  groupKey,
  members,
  onAnswerGroup,
  onDismiss,
}: {
  groupKey: string;
  members: Question[];
  onAnswerGroup: (
    groupKey: string,
    answers: Array<{ key: string; option: string | string[]; note?: string }>,
  ) => void;
  onDismiss: (key: string) => void;
}) {
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});

  const toggleOption = (q: Question, label: string) => {
    setSelections((prev) => {
      const cur = prev[q.key] ?? [];
      if (q.multiSelect) {
        const next = cur.includes(label) ? cur.filter((x) => x !== label) : [...cur, label];
        return { ...prev, [q.key]: next };
      }
      return { ...prev, [q.key]: cur[0] === label ? [] : [label] };
    });
  };

  const isQuestionAnswered = (q: Question): boolean => {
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
    <div className="question-group">
      {members.map((q) => {
        const sel = selections[q.key] ?? [];
        const note = notes[q.key] ?? '';
        return (
          <div key={q.key} className="question-item">
            <div className="question-title">{q.question}</div>
            {q.context && <div className="question-context">{q.context}</div>}
            {q.multiSelect && (
              <div className="question-subhint">Choose any that apply</div>
            )}

            <div
              className="question-options"
              role={q.multiSelect ? 'group' : 'radiogroup'}
              aria-label={q.question}
              onKeyDown={(e) => {
                if (q.multiSelect) return;
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  const curIdx = q.options.findIndex((o) => o.label === sel[0]);
                  const delta = e.key === 'ArrowDown' ? 1 : -1;
                  const nextIdx =
                    curIdx === -1
                      ? 0
                      : (curIdx + delta + q.options.length) % q.options.length;
                  setSelections((prev) => ({
                    ...prev,
                    [q.key]: [q.options[nextIdx].label],
                  }));
                }
              }}
            >
              {q.options.map((opt, idx) => {
                const isSelected = sel.includes(opt.label);
                return (
                  <button
                    key={opt.label}
                    type="button"
                    role={q.multiSelect ? 'checkbox' : 'radio'}
                    aria-checked={isSelected}
                    className={`q-option${isSelected ? ' selected' : ''}`}
                    onClick={() => toggleOption(q, opt.label)}
                  >
                    <OptionArt selected={isSelected} index={idx} />
                    <div className="q-option-body">
                      <div className="q-option-label-row">
                        <span className="q-option-label">{opt.label}</span>
                        {opt.recommended && (
                          <span className="q-option-rec">Recommended</span>
                        )}
                      </div>
                      {opt.detail && (
                        <div className="q-option-detail">{opt.detail}</div>
                      )}
                    </div>
                    <span
                      className={`q-option-check${q.multiSelect ? ' multi' : ''}`}
                      aria-hidden="true"
                    >
                      {isSelected && <Icon name="check" size={11} />}
                    </span>
                  </button>
                );
              })}
            </div>

            <textarea
              className="question-note"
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
        );
      })}

      <div className="question-actions">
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

export function Questions({
  open,
  anchorRef,
  questions,
  onAnswerGroup,
  onDismiss,
  onClose,
}: {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  questions: Question[];
  onAnswerGroup: (
    groupKey: string,
    answers: Array<{ key: string; option: string | string[]; note?: string }>,
  ) => void;
  onDismiss: (key: string) => void;
  onClose: () => void;
}) {
  const openQuestions = useMemo(() => questions.filter((q) => q.status === 'open'), [questions]);
  const closedQuestions = useMemo(() => questions.filter((q) => q.status !== 'open'), [questions]);

  const groups = useMemo(() => {
    const map = new Map<string, Question[]>();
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
      className="questions-dropdown"
      onClose={onClose}
    >
      <div className="questions-head">
        <div className="questions-head-left">
          <QuestionsHeadBadge size={24} className="questions-head-icon" />
          <h2 className="questions-head-title">Questions</h2>
        </div>
        <div className="questions-head-right">
          <span className="questions-head-count tabular">{openQuestions.length} open</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close questions">
            <Icon name="close" size={14} />
          </button>
        </div>
      </div>

      <div className="questions-body">
        {groups.length === 0 ? (
          <div className="questions-empty">
            <QuestionsEmptyEmblem />
            <div className="questions-empty-title">No open questions.</div>
            <div className="questions-empty-sub">
              The manager asks here when it needs a decision from you.
            </div>
          </div>
        ) : (
          groups.map(([groupKey, members]) => (
            <QuestionGroupForm
              key={groupKey}
              groupKey={groupKey}
              members={members}
              onAnswerGroup={onAnswerGroup}
              onDismiss={onDismiss}
            />
          ))
        )}
      </div>

      {closedQuestions.length > 0 && (
        <div className="questions-footer">
          <details className="closed-questions">
            <summary className="closed-questions-summary">
              <span className="closed-questions-left">
                <span className="closed-dot" aria-hidden="true" />
                <span>Recently closed</span>
                <span className="closed-count tabular">{closedQuestions.length}</span>
              </span>
              <span className="closed-rule" aria-hidden="true" />
              <span className="closed-chevron" aria-hidden="true">›</span>
            </summary>
            <div className="closed-questions-list">
              {closedQuestions.map((q) => (
                <div key={q.key} className="closed-q-item">
                  <div className="closed-q-question">{q.question}</div>
                  <div className="closed-q-ans">
                    {q.status === 'dismissed'
                      ? 'Dismissed'
                      : Array.isArray(q.answer)
                        ? q.answer.join(', ')
                        : q.answer}
                  </div>
                  {q.note && <div className="closed-q-note">{q.note}</div>}
                </div>
              ))}
            </div>
          </details>
        </div>
      )}
    </AnchoredDropdown>
  );
}
