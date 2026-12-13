import type { InlineComment } from '../../shared/types.ts';

export interface TextQuoteAnchor {
  messageId: string;
  exact: string;
  prefix?: string;
  suffix?: string;
}

interface TextSpan {
  node: Text;
  start: number;
  end: number;
}

const CONTEXT_LEN = 32;
const anchorStore = new Map<string, TextQuoteAnchor>();

function anchorKey(messageId: string, exact: string): string {
  return `${messageId}::${exact}`;
}

export function rememberTextAnchor(anchor: TextQuoteAnchor): void {
  anchorStore.set(anchorKey(anchor.messageId, anchor.exact), anchor);
}

export function getRememberedAnchor(messageId: string, exact: string): TextQuoteAnchor {
  return anchorStore.get(anchorKey(messageId, exact)) ?? { messageId, exact };
}

function collectTextSpans(root: Element): { text: string; spans: TextSpan[] } {
  const spans: TextSpan[] = [];
  let text = '';

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (
        parent.closest(
          '.mini-row, .tool-run, .thinking-row, .entry-meta, .entry-author-margin, .entry-project-margin, details:not([open])',
        )
      ) {
        return NodeFilter.FILTER_REJECT;
      }
      const val = node.nodeValue;
      if (!val) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let current: Node | null;
  while ((current = walker.nextNode())) {
    const t = current as Text;
    const val = t.nodeValue ?? '';
    const start = text.length;
    text += val;
    spans.push({ node: t, start, end: text.length });
  }

  return { text, spans };
}

function getSearchRoot(msgEl: Element): Element {
  return msgEl.querySelector('.entry-prose') ?? msgEl;
}

function positionToOffset(spans: TextSpan[], container: Node, offset: number): number | null {
  if (container.nodeType === Node.TEXT_NODE) {
    const hit = spans.find((s) => s.node === container);
    if (!hit) return null;
    return hit.start + Math.min(offset, hit.end - hit.start);
  }

  // Element container: find first text node at or after childNodes[offset]
  const child = container.childNodes[offset] ?? container.childNodes[container.childNodes.length - 1];
  if (!child) return null;
  for (const s of spans) {
    if (s.node === child || child.contains(s.node)) {
      return offset >= container.childNodes.length ? s.end : s.start;
    }
  }
  return null;
}

function offsetToRange(spans: TextSpan[], startOffset: number, endOffset: number): Range | null {
  if (spans.length === 0 || endOffset <= startOffset) return null;

  let startNode: Text | null = null;
  let startLocal = 0;
  let endNode: Text | null = null;
  let endLocal = 0;

  for (const span of spans) {
    if (!startNode && startOffset >= span.start && startOffset < span.end) {
      startNode = span.node;
      startLocal = startOffset - span.start;
    }
    if (endOffset > span.start && endOffset <= span.end) {
      endNode = span.node;
      endLocal = endOffset - span.start;
      break;
    }
  }

  if (!startNode || !endNode) return null;

  const range = document.createRange();
  try {
    range.setStart(startNode, startLocal);
    range.setEnd(endNode, endLocal);
    return range;
  } catch {
    return null;
  }
}

export function captureTextAnchor(
  msgEl: Element,
  range: Range,
  messageId: string,
): TextQuoteAnchor | null {
  const exact = range.toString().trim();
  if (!exact) return null;

  const root = getSearchRoot(msgEl);
  const { text, spans } = collectTextSpans(root);
  const rawStart = positionToOffset(spans, range.startContainer, range.startOffset);
  const rawEnd = positionToOffset(spans, range.endContainer, range.endOffset);

  if (rawStart !== null && rawEnd !== null && rawEnd > rawStart) {
    const slice = text.slice(rawStart, rawEnd);
    const leadTrim = slice.length - slice.trimStart().length;
    const trailTrim = slice.length - slice.trimEnd().length;
    const start = rawStart + leadTrim;
    const end = Math.max(start, rawEnd - trailTrim);
    const anchor: TextQuoteAnchor = {
      messageId,
      exact: text.slice(start, end) || exact,
      prefix: text.slice(Math.max(0, start - CONTEXT_LEN), start) || undefined,
      suffix: text.slice(end, Math.min(text.length, end + CONTEXT_LEN)) || undefined,
    };
    rememberTextAnchor(anchor);
    return anchor;
  }

  const fallback: TextQuoteAnchor = { messageId, exact };
  rememberTextAnchor(fallback);
  return fallback;
}

function findNormalizedMatch(
  text: string,
  exact: string,
): { start: number; end: number } | null {
  const normChars: string[] = [];
  const origIdx: number[] = [];
  let prevSpace = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      if (!prevSpace) {
        normChars.push(' ');
        origIdx.push(i);
        prevSpace = true;
      }
    } else {
      normChars.push(ch);
      origIdx.push(i);
      prevSpace = false;
    }
  }

  const normText = normChars.join('');
  const normExact = exact.replace(/\s+/g, ' ').trim();
  if (!normExact) return null;

  const idx = normText.indexOf(normExact);
  if (idx === -1) return null;

  const start = origIdx[idx];
  const lastNormIdx = idx + normExact.length - 1;
  const end = (origIdx[lastNormIdx] ?? start) + 1;
  return { start, end };
}

export function resolveTextAnchor(
  container: HTMLElement,
  anchor: TextQuoteAnchor,
): Range | null {
  if (!anchor.messageId || !anchor.exact) return null;

  const escapedId =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(anchor.messageId)
      : anchor.messageId.replace(/"/g, '\\"');
  const msgEl = container.querySelector(`[data-comment-message-id="${escapedId}"]`);
  if (!msgEl) return null;

  const root = getSearchRoot(msgEl);
  const { text, spans } = collectTextSpans(root);
  if (!text) return null;

  // Find all exact occurrences and pick the best match using prefix/suffix
  const candidates: number[] = [];
  let pos = 0;
  while ((pos = text.indexOf(anchor.exact, pos)) !== -1) {
    candidates.push(pos);
    pos += Math.max(1, anchor.exact.length);
  }

  if (candidates.length > 0) {
    let bestPos = candidates[0];
    if (candidates.length > 1 && (anchor.prefix || anchor.suffix)) {
      let bestScore = -1;
      for (const c of candidates) {
        let score = 0;
        if (anchor.prefix) {
          const before = text.slice(Math.max(0, c - anchor.prefix.length), c);
          if (before === anchor.prefix) score += 2;
          else if (before.endsWith(anchor.prefix.slice(-8))) score += 1;
        }
        if (anchor.suffix) {
          const after = text.slice(
            c + anchor.exact.length,
            c + anchor.exact.length + anchor.suffix.length,
          );
          if (after === anchor.suffix) score += 2;
          else if (after.startsWith(anchor.suffix.slice(0, 8))) score += 1;
        }
        if (score > bestScore) {
          bestScore = score;
          bestPos = c;
        }
      }
    }
    return offsetToRange(spans, bestPos, bestPos + anchor.exact.length);
  }

  // Whitespace-normalized fallback
  const norm = findNormalizedMatch(text, anchor.exact);
  if (!norm) return null;
  return offsetToRange(spans, norm.start, norm.end);
}

export function clearInlineCommentHighlights(): void {
  const cssHl = (
    typeof CSS !== 'undefined'
      ? (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
      : undefined
  );
  cssHl?.delete('inline-comment');
}

export function syncInlineCommentHighlights(
  container: HTMLElement | null,
  comments: InlineComment[],
  draftRange?: Range | null,
): void {
  const cssHl = (
    typeof CSS !== 'undefined'
      ? (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
      : undefined
  );
  const HighlightCtor = (
    typeof window !== 'undefined'
      ? (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight
      : undefined
  );
  if (!cssHl || !HighlightCtor) return;

  const ranges: Range[] = [];
  if (container) {
    for (const c of comments) {
      const anchor = getRememberedAnchor(c.messageId, c.quote);
      const r = resolveTextAnchor(container, anchor);
      if (r) ranges.push(r);
    }
  }
  if (draftRange && !draftRange.collapsed) {
    ranges.push(draftRange);
  }

  if (ranges.length === 0) {
    cssHl.delete('inline-comment');
  } else {
    cssHl.set('inline-comment', new HighlightCtor(...ranges));
  }
}
