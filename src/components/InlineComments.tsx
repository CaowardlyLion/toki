import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { InlineComment, TextAnchor } from '../../shared/types.ts';
import { Icon } from './icons.tsx';
import {
  captureTextAnchor,
  clearInlineCommentHighlights,
  syncInlineCommentHighlights,
} from './textAnchors.ts';

export const COMMENTED_MESSAGE_HEADER = 'I commented on these passages from the conversation.';

export interface SelectionDraft {
  messageId: string;
  quote: string;
  anchor: TextAnchor;
  x: number;
  y: number;
  range: Range;
  composing: boolean;
}

export interface InlineCommentsContextValue {
  hasProvider: boolean;
  setRoot: (el: HTMLElement | null) => void;
  pendingComments: InlineComment[];
  addComment: (messageId: string, quote: string, comment: string, anchor?: TextAnchor) => void;
  removeComment: (id: string) => void;
  clearComments: () => void;
}

const NOOP = () => {};

const InlineCommentsContext = createContext<InlineCommentsContextValue>({
  hasProvider: false,
  setRoot: NOOP,
  pendingComments: [],
  addComment: NOOP,
  removeComment: NOOP,
  clearComments: NOOP,
});

export function useInlineComments(): InlineCommentsContextValue {
  return useContext(InlineCommentsContext);
}

/**
 * Serializes pending inline comments into a user message body under the exact
 * `I commented on these passages from the conversation.` heading.
 */
export function commentedMessage(body: string, comments: InlineComment[]): string {
  const trimmed = body.trim();
  if (comments.length === 0) return trimmed;
  const passages = comments
    .map((c) => {
      const quoted = c.quote
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
      return `${quoted}\n${c.comment}`;
    })
    .join('\n\n');
  const section = `${COMMENTED_MESSAGE_HEADER}\n\n${passages}`;
  return trimmed ? `${section}\n\n${trimmed}` : section;
}

interface ParsedCommentedPart {
  quote: string;
  comment: string;
}

function parseCommentedMessage(
  text: string,
): { parts: ParsedCommentedPart[]; tail: string } | null {
  if (!text.startsWith(COMMENTED_MESSAGE_HEADER)) return null;
  const rest = text.slice(COMMENTED_MESSAGE_HEADER.length).trimStart();
  if (!rest) return null;

  const chunks = rest.split(/\n\n+/);
  const parts: ParsedCommentedPart[] = [];
  const tailChunks: string[] = [];
  let inTail = false;

  for (const chunk of chunks) {
    const lines = chunk.split('\n');
    if (!inTail && lines[0]?.startsWith('>')) {
      const quoteLines: string[] = [];
      const commentLines: string[] = [];
      let readingQuote = true;
      for (const line of lines) {
        if (readingQuote && line.startsWith('>')) {
          quoteLines.push(line.replace(/^>\s?/, ''));
        } else {
          readingQuote = false;
          commentLines.push(line);
        }
      }
      parts.push({
        quote: quoteLines.join('\n').trim(),
        comment: commentLines.join('\n').trim(),
      });
    } else {
      inTail = true;
      tailChunks.push(chunk);
    }
  }

  if (parts.length === 0) return null;
  return { parts, tail: tailChunks.join('\n\n').trim() };
}

export function CommentedMessage({ text }: { text: string }) {
  const parsed = useMemo(() => parseCommentedMessage(text), [text]);
  if (!parsed) {
    return <>{text}</>;
  }

  return (
    <div className="commented-msg">
      <div className="commented-msg-head">{COMMENTED_MESSAGE_HEADER}</div>
      <div className="commented-msg-list">
        {parsed.parts.map((p, idx) => (
          <div key={idx} className="commented-msg-item">
            <blockquote className="commented-msg-quote">{p.quote}</blockquote>
            {p.comment && <div className="commented-msg-note">{p.comment}</div>}
          </div>
        ))}
      </div>
      {parsed.tail && <div className="commented-msg-tail">{parsed.tail}</div>}
    </div>
  );
}

function closestCommentItem(node: Node | null): Element | null {
  if (!node) return null;
  const el = node instanceof Element ? node : node.parentElement;
  if (!el) return null;
  return el.closest('[data-comment-item]') ?? el.closest('[data-comment-message-id]');
}

function isInteractiveSelection(node: Node | null): boolean {
  if (!node) return false;
  const el = node instanceof Element ? node : node.parentElement;
  if (!el) return false;
  return Boolean(el.closest('button, input, textarea, select, .md-code-actions, .inline-comment-pop'));
}

function useSelectionPopover(
  root: HTMLElement | null,
  comments: InlineComment[],
  onCommit: (messageId: string, quote: string, comment: string, anchor: TextAnchor) => void,
) {
  const [draft, setDraft] = useState<SelectionDraft | null>(null);
  const [note, setNote] = useState('');
  const popRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const inspectSelection = useCallback(() => {
    if (!root) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    if (range.collapsed) return;
    if (isInteractiveSelection(range.startContainer) || isInteractiveSelection(range.endContainer)) {
      return;
    }

    // Require BOTH range endpoints inside the SAME single [data-comment-item] row
    const startItem = closestCommentItem(range.startContainer);
    const endItem = closestCommentItem(range.endContainer);
    if (!startItem || !endItem || startItem !== endItem || !root.contains(startItem)) {
      return;
    }

    const messageId =
      startItem.getAttribute('data-comment-item') ??
      startItem.getAttribute('data-comment-message-id') ??
      '';
    if (!messageId) return;

    const text = range.toString().trim();
    if (text.length < 2 || text.length > 1000) return;

    const cloned = range.cloneRange();
    const captured = captureTextAnchor(startItem, cloned, messageId);
    if (!captured) return;

    const rect = cloned.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    setDraft({
      messageId,
      quote: captured.exact,
      anchor: captured.anchor,
      x: Math.min(window.innerWidth - 336, Math.max(16, rect.left)),
      y: Math.min(window.innerHeight - 190, Math.max(56, rect.bottom + 8)),
      range: cloned,
      composing: false,
    });
    setNote('');
  }, [root]);

  // Listen to BOTH mouseup and keyup on the active visible root
  useEffect(() => {
    if (!root) return;
    const onMouseUp = () => inspectSelection();
    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.shiftKey ||
        e.key === 'Shift' ||
        e.key.startsWith('Arrow') ||
        e.key === 'Home' ||
        e.key === 'End' ||
        e.key === 'PageUp' ||
        e.key === 'PageDown'
      ) {
        inspectSelection();
      }
    };

    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('keyup', onKeyUp);
    return () => {
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('keyup', onKeyUp);
    };
  }, [root, inspectSelection]);

  // Dismiss popover on outside mousedown or Escape
  useEffect(() => {
    if (!draft) return;
    const onDocDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setDraft(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setDraft(null);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [draft]);

  // Paint highlights via CSS Custom Highlight API + MutationObserver so anchors restore after DOM updates
  useEffect(() => {
    const sync = () => {
      syncInlineCommentHighlights(root, comments, draft?.range ?? null);
    };

    sync();

    if (!root || (comments.length === 0 && !draft)) {
      return () => {
        if (comments.length === 0 && !draft) {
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
    observer.observe(root, { childList: true, subtree: true, characterData: true });

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [root, comments, draft]);

  useEffect(() => {
    return () => clearInlineCommentHighlights();
  }, []);

  const openComposer = () => {
    setDraft((prev) => (prev ? { ...prev, composing: true } : null));
    window.setTimeout(() => textareaRef.current?.focus(), 16);
  };

  const submit = () => {
    if (!draft || !note.trim()) return;
    onCommit(draft.messageId, draft.quote, note.trim(), draft.anchor);
    setDraft(null);
    setNote('');
    window.getSelection()?.removeAllRanges();
  };

  const popover =
    draft && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popRef}
            className={`inline-comment-pop${draft.composing ? ' is-composing' : ''}`}
            style={{ left: draft.x, top: draft.y }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {!draft.composing ? (
              <button
                type="button"
                className="inline-comment-trigger"
                onClick={openComposer}
              >
                <Icon name="comment" size={14} />
                <span>Comment</span>
              </button>
            ) : (
              <div className="inline-comment-composer">
                <div className="inline-comment-head">
                  <span className="section-label">Add comment</span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setDraft(null)}
                    aria-label="Close comment popover"
                  >
                    <Icon name="close" size={14} />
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
                      e.stopPropagation();
                      setDraft(null);
                    } else if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                />
                <div className="inline-comment-actions">
                  <button type="button" className="ghost small" onClick={() => setDraft(null)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="primary small"
                    disabled={!note.trim()}
                    onClick={submit}
                  >
                    Add
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )
      : null;

  return popover;
}

export function InlineCommentsProvider({
  children,
  comments: controlledComments,
  onAddComment,
  onRemoveComment,
  onClearComments,
}: {
  children: React.ReactNode;
  comments?: InlineComment[];
  onAddComment?: (comment: InlineComment) => void;
  onRemoveComment?: (id: string) => void;
  onClearComments?: () => void;
}) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [internalComments, setInternalComments] = useState<InlineComment[]>([]);

  const pendingComments = controlledComments ?? internalComments;

  const addComment = useCallback(
    (messageId: string, quote: string, comment: string, anchor?: TextAnchor) => {
      const next: InlineComment = {
        id: `ic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        messageId,
        quote,
        comment,
        anchor,
      };
      if (onAddComment) {
        onAddComment(next);
      } else {
        setInternalComments((prev) => [...prev, next]);
      }
    },
    [onAddComment],
  );

  const removeComment = useCallback(
    (id: string) => {
      if (onRemoveComment) {
        onRemoveComment(id);
      } else {
        setInternalComments((prev) => prev.filter((c) => c.id !== id));
      }
    },
    [onRemoveComment],
  );

  const clearComments = useCallback(() => {
    if (onClearComments) {
      onClearComments();
    } else {
      setInternalComments([]);
    }
  }, [onClearComments]);

  const popover = useSelectionPopover(root, pendingComments, addComment);

  const ctx = useMemo<InlineCommentsContextValue>(
    () => ({
      hasProvider: true,
      setRoot,
      pendingComments,
      addComment,
      removeComment,
      clearComments,
    }),
    [pendingComments, addComment, removeComment, clearComments],
  );

  return (
    <InlineCommentsContext.Provider value={ctx}>
      {children}
      {popover}
    </InlineCommentsContext.Provider>
  );
}

/**
 * Dual-mode export:
 * - When given `children`, behaves identically to `InlineCommentsProvider` (mounted outside `.messages`).
 * - When given `containerRef` + `onSaveComment` (legacy fallback), portals the popover to `document.body`.
 */
export function InlineComments(
  props:
    | {
        children: React.ReactNode;
        comments?: InlineComment[];
        onAddComment?: (comment: InlineComment) => void;
        onRemoveComment?: (id: string) => void;
        onClearComments?: () => void;
      }
    | {
        containerRef: React.RefObject<HTMLElement | null>;
        inlineComments?: InlineComment[];
        onSaveComment: (messageId: string, quote: string, comment: string, anchor?: TextAnchor) => void;
      },
) {
  if ('children' in props) {
    return <InlineCommentsProvider {...props} />;
  }

  return <LegacyInlineComments {...props} />;
}

function LegacyInlineComments({
  containerRef,
  inlineComments = [],
  onSaveComment,
}: {
  containerRef: React.RefObject<HTMLElement | null>;
  inlineComments?: InlineComment[];
  onSaveComment: (messageId: string, quote: string, comment: string, anchor?: TextAnchor) => void;
}) {
  const [root, setRoot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setRoot(containerRef.current);
  }, [containerRef]);

  return useSelectionPopover(root, inlineComments, onSaveComment);
}
