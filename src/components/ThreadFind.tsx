import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './icons.tsx';

export interface ThreadFindProps {
  /** Wrapper mode: enables Cmd/Ctrl+F and scopes search to visible `:scope > .messages:not([hidden])` */
  enabled?: boolean;
  /** View scope identifier (`'chat'` | `'projects'`); resets/refreshes active search when changed */
  scope?: string;
  children?: React.ReactNode;
  /** Legacy controlled mode props */
  open?: boolean;
  containerRef?: React.RefObject<HTMLElement | null>;
  onClose?: () => void;
  onOpenChange?: (open: boolean) => void;
}

interface TextSpan {
  node: Text;
  start: number;
  end: number;
}

function collectBlockSpans(block: Element): { text: string; spans: TextSpan[] } {
  const spans: TextSpan[] = [];
  let text = '';

  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest('.mini-row, .tool-run, .thinking-row, .tool-call-row, details:not([open])')) {
        return NodeFilter.FILTER_REJECT;
      }
      if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let cur: Node | null;
  while ((cur = walker.nextNode())) {
    const t = cur as Text;
    const val = t.nodeValue ?? '';
    const start = text.length;
    text += val;
    spans.push({ node: t, start, end: text.length });
  }

  return { text, spans };
}

function makeRangeFromSpans(spans: TextSpan[], start: number, end: number): Range | null {
  let startNode: Text | null = null;
  let startOffset = 0;
  let endNode: Text | null = null;
  let endOffset = 0;

  for (const s of spans) {
    if (!startNode && start >= s.start && start < s.end) {
      startNode = s.node;
      startOffset = start - s.start;
    }
    if (end > s.start && end <= s.end) {
      endNode = s.node;
      endOffset = end - s.start;
      break;
    }
  }

  if (!startNode || !endNode) return null;
  try {
    const r = document.createRange();
    r.setStart(startNode, startOffset);
    r.setEnd(endNode, endOffset);
    return r;
  } catch {
    return null;
  }
}

function clearCssHighlights(): void {
  const cssHl =
    typeof CSS !== 'undefined'
      ? (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
      : undefined;
  cssHl?.delete('thread-find');
  cssHl?.delete('thread-find-active');
}

export function ThreadFind({
  enabled = true,
  scope = 'chat',
  children,
  open: controlledOpen,
  containerRef,
  onClose,
  onOpenChange,
}: ThreadFindProps) {
  const isControlled = controlledOpen !== undefined;
  const [internalOpen, setInternalOpen] = useState(false);
  const open = isControlled ? controlledOpen : internalOpen;

  const hostRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [ranges, setRanges] = useState<Range[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setInternalOpen(next);
      }
      onOpenChange?.(next);
      if (!next) {
        onClose?.();
      }
    },
    [isControlled, onClose, onOpenChange],
  );

  // Resolve the active visible `.messages` root (works in both Chat and Projects!)
  const getActiveRoot = useCallback((): HTMLElement | null => {
    if (containerRef?.current) return containerRef.current;
    if (!hostRef.current) return null;
    return hostRef.current.querySelector<HTMLElement>(':scope > .messages:not([hidden])');
  }, [containerRef]);

  // Self-manage Cmd/Ctrl+F in wrapper mode when enabled
  useEffect(() => {
    if (isControlled || !enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setOpen(true);
        window.setTimeout(() => {
          inputRef.current?.focus();
          inputRef.current?.select();
        }, 16);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isControlled, enabled, setOpen]);

  // Close when disabled
  useEffect(() => {
    if (!enabled && open && !isControlled) {
      setOpen(false);
    }
  }, [enabled, open, isControlled, setOpen]);

  // Focus input on open; clear highlights on close/unmount
  useEffect(() => {
    if (open) {
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 16);
    } else {
      clearCssHighlights();
    }
    return () => clearCssHighlights();
  }, [open]);

  // Search ONLY final assistant replies (`.final-reply`), join text nodes per block,
  // reverse the ENTIRE range list for strict bottom-up order, and observe DOM mutations.
  useEffect(() => {
    if (!open || !enabled) {
      setRanges([]);
      setActiveIdx(0);
      clearCssHighlights();
      return;
    }

    const q = query.trim().toLowerCase();
    const root = getActiveRoot();
    if (!q || !root) {
      setRanges([]);
      setActiveIdx(0);
      clearCssHighlights();
      return;
    }

    const runSearch = () => {
      const activeRoot = getActiveRoot();
      if (!activeRoot) {
        setRanges([]);
        return;
      }

      const blocks = Array.from(activeRoot.querySelectorAll('.final-reply'));
      const found: Range[] = [];

      for (const block of blocks) {
        const { text, spans } = collectBlockSpans(block);
        if (!text) continue;
        const lower = text.toLowerCase();
        let pos = 0;
        while ((pos = lower.indexOf(q, pos)) !== -1) {
          const r = makeRangeFromSpans(spans, pos, pos + q.length);
          if (r) found.push(r);
          pos += q.length;
        }
      }

      // Reverse the entire match list for strict bottom-up order:
      // bottom-most match in bottom-most message is match #1!
      found.reverse();

      setRanges(found);
      setActiveIdx((prev) => (found.length === 0 ? 0 : Math.min(prev, found.length - 1)));
    };

    runSearch();

    let rafId = 0;
    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(runSearch);
    };

    const observer = new MutationObserver(schedule);
    observer.observe(root, { childList: true, subtree: true, characterData: true });

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [open, enabled, query, scope, getActiveRoot]);

  // Reset active index to 0 (bottom-most match) whenever query or scope changes
  useEffect(() => {
    setActiveIdx(0);
  }, [query, scope]);

  // Paint matches via CSS Custom Highlight API and scroll active match into view
  useEffect(() => {
    const cssHl =
      typeof CSS !== 'undefined'
        ? (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
        : undefined;
    const HighlightCtor =
      typeof window !== 'undefined'
        ? (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight
        : undefined;

    clearCssHighlights();
    if (!open || !enabled || ranges.length === 0) return;

    const clampedIdx = Math.max(0, Math.min(activeIdx, ranges.length - 1));
    const active = ranges[clampedIdx];

    if (cssHl && HighlightCtor) {
      const others = ranges.filter((_, i) => i !== clampedIdx);
      if (others.length > 0) {
        cssHl.set('thread-find', new HighlightCtor(...others));
      }
      if (active) {
        cssHl.set('thread-find-active', new HighlightCtor(active));
      }
    }

    if (active) {
      const rect = active.getBoundingClientRect();
      const reduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (rect.top < 120 || rect.bottom > window.innerHeight - 100) {
        active.startContainer.parentElement?.scrollIntoView({
          block: 'center',
          behavior: reduced ? 'auto' : 'smooth',
        });
      }
    }
  }, [open, enabled, ranges, activeIdx]);

  const step = (delta: number) => {
    if (ranges.length === 0) return;
    setActiveIdx((i) => (i + delta + ranges.length) % ranges.length);
  };

  const bar = open && enabled && (
    <div className="thread-find" role="search" aria-label="Find in final replies">
      <Icon name="search" size={14} />
      <input
        ref={inputRef}
        type="text"
        className="thread-find-input"
        placeholder="Find in final replies…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            setOpen(false);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            step(e.shiftKey ? -1 : 1);
          }
        }}
      />
      <span className="thread-find-count tabular">
        {ranges.length > 0 ? `${activeIdx + 1} / ${ranges.length}` : query.trim() ? '0 / 0' : ''}
      </span>
      <button
        type="button"
        className="icon-btn thread-find-prev"
        title="Newer match (Shift+Enter)"
        aria-label="Newer match"
        disabled={ranges.length === 0}
        onClick={() => step(-1)}
      >
        <Icon name="chevron" size={14} />
      </button>
      <button
        type="button"
        className="icon-btn thread-find-next"
        title="Older match (Enter)"
        aria-label="Older match"
        disabled={ranges.length === 0}
        onClick={() => step(1)}
      >
        <Icon name="chevron" size={14} />
      </button>
      <button
        type="button"
        className="icon-btn"
        title="Close (Escape)"
        aria-label="Close find"
        onClick={() => setOpen(false)}
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  );

  if (children !== undefined) {
    return (
      <div ref={hostRef} className="thread-find-host">
        {bar}
        {children}
      </div>
    );
  }

  return bar || null;
}
