import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './Icons.tsx';

export function ThreadFind({
  open,
  containerRef,
  onClose,
}: {
  open: boolean;
  containerRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [ranges, setRanges] = useState<Range[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);

  const clearHighlights = useCallback(() => {
    const cssHl = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
    cssHl?.delete('thread-find');
    cssHl?.delete('thread-find-active');
  }, []);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 20);
    } else {
      clearHighlights();
    }
    return () => clearHighlights();
  }, [open, clearHighlights]);

  useEffect(() => {
    if (!open || !query.trim() || !containerRef.current) {
      setRanges([]);
      setActiveIdx(0);
      clearHighlights();
      return;
    }

    const q = query.trim().toLowerCase();
    const roots = Array.from(
      containerRef.current.querySelectorAll('[data-find-scope="final"]'),
    );
    // Search newest-to-oldest
    roots.reverse();

    const found: Range[] = [];
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (parent.closest('.mini-row, .tool-run, details:not([open])')) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      let textNode: Node | null;
      while ((textNode = walker.nextNode())) {
        const val = textNode.nodeValue ?? '';
        const lower = val.toLowerCase();
        let pos = 0;
        while ((pos = lower.indexOf(q, pos)) !== -1) {
          const r = document.createRange();
          r.setStart(textNode, pos);
          r.setEnd(textNode, pos + q.length);
          found.push(r);
          pos += q.length;
        }
      }
    }

    setRanges(found);
    setActiveIdx(0);
  }, [open, query, containerRef, clearHighlights]);

  useEffect(() => {
    const cssHl = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
    const HighlightCtor = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (!cssHl || !HighlightCtor) return;

    clearHighlights();
    if (ranges.length === 0) return;

    const others = ranges.filter((_, i) => i !== activeIdx);
    if (others.length > 0) {
      cssHl.set('thread-find', new HighlightCtor(...others));
    }
    const active = ranges[activeIdx];
    if (active) {
      cssHl.set('thread-find-active', new HighlightCtor(active));
      const rect = active.getBoundingClientRect();
      const container = containerRef.current;
      if (container && (rect.top < 120 || rect.bottom > window.innerHeight - 100)) {
        active.startContainer.parentElement?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
  }, [ranges, activeIdx, clearHighlights, containerRef]);

  if (!open) return null;

  const step = (delta: number) => {
    if (ranges.length === 0) return;
    setActiveIdx((i) => (i + delta + ranges.length) % ranges.length);
  };

  return (
    <div className="thread-find">
      <Icon name="search" size={15} />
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
            onClose();
          } else if (e.key === 'Enter') {
            e.preventDefault();
            step(e.shiftKey ? -1 : 1);
          }
        }}
      />
      <span className="thread-find-count">
        {ranges.length > 0 ? `${activeIdx + 1} / ${ranges.length}` : query.trim() ? '0 / 0' : ''}
      </span>
      <button type="button" className="icon-btn" title="Previous match (Shift+Enter)" onClick={() => step(-1)}>
        <Icon name="chevron" size={14} />
      </button>
      <button type="button" className="icon-btn" title="Next match (Enter)" onClick={() => step(1)}>
        <span style={{ display: 'inline-flex', transform: 'rotate(180deg)' }}>
          <Icon name="chevron" size={14} />
        </span>
      </button>
      <button type="button" className="icon-btn" title="Close (Escape)" onClick={onClose}>
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}
