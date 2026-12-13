import React, { useEffect, useRef, useState } from 'react';
import type { InlineComment } from '../../shared/types.ts';
import { Icon } from './Icons.tsx';
import {
  captureTextAnchor,
  clearInlineCommentHighlights,
  rememberTextAnchor,
  syncInlineCommentHighlights,
  type TextQuoteAnchor,
} from './textAnchors.ts';

export interface SelectionDraft {
  messageId: string;
  quote: string;
  x: number;
  y: number;
  anchor?: TextQuoteAnchor;
  range?: Range;
}

export function InlineComments({
  containerRef,
  inlineComments = [],
  onSaveComment,
}: {
  containerRef: React.RefObject<HTMLElement | null>;
  inlineComments?: InlineComment[];
  onSaveComment: (messageId: string, quote: string, comment: string) => void;
}) {
  const [draft, setDraft] = useState<SelectionDraft | null>(null);
  const [note, setNote] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  // Listen for text selection inside assistant messages
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onMouseUp = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
      const text = sel.toString().trim();
      if (text.length < 4 || text.length > 500) return;

      const anchorNode =
        sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement;
      const msgEl = anchorNode?.closest('[data-comment-message-id]');
      if (!msgEl || !el.contains(msgEl)) return;

      const range = sel.getRangeAt(0).cloneRange();
      const rect = range.getBoundingClientRect();
      const messageId = msgEl.getAttribute('data-comment-message-id') ?? '';
      if (!messageId) return;

      const anchor = captureTextAnchor(msgEl, range, messageId) ?? undefined;

      setDraft({
        messageId,
        quote: anchor?.exact ?? text,
        x: Math.min(window.innerWidth - 320, Math.max(16, rect.left)),
        y: Math.min(window.innerHeight - 170, Math.max(60, rect.bottom + 8)),
        anchor,
        range,
      });
      setNote('');
      window.setTimeout(() => textareaRef.current?.focus(), 20);
    };

    el.addEventListener('mouseup', onMouseUp);
    return () => el.removeEventListener('mouseup', onMouseUp);
  }, [containerRef]);

  // Dismiss popover on outside mousedown
  useEffect(() => {
    if (!draft) return;
    const onDocDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setDraft(null);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [draft]);

  // Persist CSS Custom Highlights for saved inlineComments (+ active draft range)
  useEffect(() => {
    const el = containerRef.current;
    const sync = () => {
      syncInlineCommentHighlights(el, inlineComments, draft?.range ?? null);
    };

    sync();

    if (!el || (inlineComments.length === 0 && !draft)) {
      return () => {
        if (inlineComments.length === 0 && !draft) {
          clearInlineCommentHighlights();
        }
      };
    }

    let rafId = 0;
    const scheduleSync = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(sync);
    };

    const observer = new MutationObserver(scheduleSync);
    observer.observe(el, { childList: true, subtree: true, characterData: true });

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [containerRef, inlineComments, draft]);

  // Clear highlight on unmount
  useEffect(() => {
    return () => clearInlineCommentHighlights();
  }, []);

  if (!draft) return null;

  const submit = () => {
    if (!note.trim()) return;
    if (draft.anchor) {
      rememberTextAnchor(draft.anchor);
    }
    onSaveComment(draft.messageId, draft.quote, note.trim());
    setDraft(null);
    setNote('');
    window.getSelection()?.removeAllRanges();
  };

  return (
    <div
      ref={popRef}
      className="inline-comment-pop"
      style={{ left: draft.x, top: draft.y }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="section-label">Add inline comment</span>
        <button type="button" className="icon-btn" onClick={() => setDraft(null)} aria-label="Close">
          <Icon name="close" size={13} />
        </button>
      </div>
      <div className="inline-comment-quote">“{draft.quote}”</div>
      <textarea
        ref={textareaRef}
        className="field-textarea"
        rows={2}
        placeholder="Comment on this passage…"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            setDraft(null);
          } else if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
        <button type="button" className="ghost small" onClick={() => setDraft(null)}>
          Cancel
        </button>
        <button type="button" className="primary small" disabled={!note.trim()} onClick={submit}>
          Attach
        </button>
      </div>
    </div>
  );
}
