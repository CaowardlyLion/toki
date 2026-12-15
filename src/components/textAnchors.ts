import type { InlineComment, TextAnchor } from '../../shared/types.ts';

export interface TextQuoteContext {
  prefix?: string;
  suffix?: string;
}

export interface CapturedAnchor {
  messageId: string;
  exact: string;
  anchor: TextAnchor;
  prefix?: string;
  suffix?: string;
}

interface TextSpan {
  node: Text;
  start: number;
  end: number;
}

const CONTEXT_LEN = 32;
const contextStore = new Map<string, TextQuoteContext>();

function contextKey(messageId: string, anchor: TextAnchor): string {
  return `${messageId}::${anchor.start}:${anchor.end}:${anchor.anchorText}`;
}

export function rememberAnchorContext(
  messageId: string,
  anchor: TextAnchor,
  ctx: TextQuoteContext,
): void {
  contextStore.set(contextKey(messageId, anchor), ctx);
}

function getRememberedContext(messageId: string, anchor?: TextAnchor): TextQuoteContext | undefined {
  if (!anchor) return undefined;
  return contextStore.get(contextKey(messageId, anchor));
}

const EXCLUDED_SELECTOR =
  '.entry-meta, .entry-author-margin, .entry-project-margin, .mini-entry-head, .tool-run, .thinking-row, .tool-call-row, details:not([open])';

function isExcludedDescendant(node: Element, root: Element): boolean {
  let cur: Element | null = node;
  while (cur && cur !== root) {
    if (cur.matches(EXCLUDED_SELECTOR)) return true;
    cur = cur.parentElement;
  }
  return false;
}

function collectTextSpans(root: Element): { text: string; spans: TextSpan[] } {
  const spans: TextSpan[] = [];
  let text = '';

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (isExcludedDescendant(parent, root)) {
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

function getSearchRoot(itemEl: Element): Element {
  return (
    itemEl.querySelector(':scope > .entry-content > .entry-prose-wrap > .entry-prose') ??
    itemEl.querySelector(':scope > .mini-entry-body') ??
    itemEl.querySelector('.entry-prose') ??
    itemEl
  );
}

/**
 * Exact DOM boundary -> character offset resolver.
 * Handles both text-node endpoints and element-boundary endpoints accurately
 * (including when a final child element contains multiple text spans).
 */
function positionToOffset(spans: TextSpan[], container: Node, offset: number): number | null {
  if (spans.length === 0) return null;

  if (container.nodeType === Node.TEXT_NODE) {
    const hit = spans.find((s) => s.node === container);
    if (!hit) return null;
    return hit.start + Math.max(0, Math.min(offset, hit.end - hit.start));
  }

  // Element/fragment boundary: use a collapsed Range at (container, offset) and compare
  // against each span's start/end in document order.
  const probe = document.createRange();
  try {
    const clampedOffset = Math.max(0, Math.min(offset, container.childNodes.length));
    probe.setStart(container, clampedOffset);
    probe.collapse(true);
  } catch {
    return null;
  }

  const spanRange = document.createRange();
  for (const span of spans) {
    // Check if probe is at or before the start of this span
    spanRange.setStart(span.node, 0);
    spanRange.collapse(true);
    if (probe.compareBoundaryPoints(Range.START_TO_START, spanRange) <= 0) {
      return span.start;
    }

    // Check if probe is before or at the end of this span
    spanRange.setStart(span.node, span.node.length);
    spanRange.collapse(true);
    if (probe.compareBoundaryPoints(Range.START_TO_START, spanRange) <= 0) {
      return span.end;
    }
  }

  // Probe is after all collected spans
  return spans[spans.length - 1].end;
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
  itemEl: Element,
  range: Range,
  messageId: string,
): CapturedAnchor | null {
  const fallbackExact = range.toString().trim();
  if (!fallbackExact) return null;

  const root = getSearchRoot(itemEl);
  const { text, spans } = collectTextSpans(root);
  const rawStart = positionToOffset(spans, range.startContainer, range.startOffset);
  const rawEnd = positionToOffset(spans, range.endContainer, range.endOffset);

  if (rawStart !== null && rawEnd !== null && rawEnd > rawStart) {
    const slice = text.slice(rawStart, rawEnd);
    const leadTrim = slice.length - slice.trimStart().length;
    const trailTrim = slice.length - slice.trimEnd().length;
    const start = rawStart + leadTrim;
    const end = Math.max(start, rawEnd - trailTrim);
    const anchorText = text.slice(start, end) || fallbackExact;
    const anchor: TextAnchor = { start, end, anchorText };
    const prefix = text.slice(Math.max(0, start - CONTEXT_LEN), start) || undefined;
    const suffix = text.slice(end, Math.min(text.length, end + CONTEXT_LEN)) || undefined;
    rememberAnchorContext(messageId, anchor, { prefix, suffix });
    return { messageId, exact: anchorText, anchor, prefix, suffix };
  }

  // Fallback: locate fallbackExact directly in root text
  const idx = text.indexOf(fallbackExact);
  if (idx !== -1) {
    const start = idx;
    const end = idx + fallbackExact.length;
    const anchor: TextAnchor = { start, end, anchorText: fallbackExact };
    const prefix = text.slice(Math.max(0, start - CONTEXT_LEN), start) || undefined;
    const suffix = text.slice(end, Math.min(text.length, end + CONTEXT_LEN)) || undefined;
    rememberAnchorContext(messageId, anchor, { prefix, suffix });
    return { messageId, exact: fallbackExact, anchor, prefix, suffix };
  }

  const anchor: TextAnchor = { start: 0, end: fallbackExact.length, anchorText: fallbackExact };
  return { messageId, exact: fallbackExact, anchor };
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

function findItemElement(container: HTMLElement, messageId: string): Element | null {
  const escapedId =
    typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
      ? CSS.escape(messageId)
      : messageId.replace(/"/g, '\\"');
  return (
    container.querySelector(`[data-comment-item="${escapedId}"]`) ??
    container.querySelector(`[data-comment-message-id="${escapedId}"]`)
  );
}

export function resolveCommentRange(
  container: HTMLElement,
  comment: InlineComment,
): Range | null {
  if (!comment.messageId) return null;
  const itemEl = findItemElement(container, comment.messageId);
  if (!itemEl) return null;

  const root = getSearchRoot(itemEl);
  const { text, spans } = collectTextSpans(root);
  if (!text) return null;

  const anchor = comment.anchor;
  const needle = anchor?.anchorText || comment.quote;
  if (!needle) return null;

  // 1. Exact character-offset match using persistent { start, end, anchorText }
  if (
    anchor &&
    anchor.start >= 0 &&
    anchor.end <= text.length &&
    anchor.end > anchor.start &&
    text.slice(anchor.start, anchor.end) === anchor.anchorText
  ) {
    return offsetToRange(spans, anchor.start, anchor.end);
  }

  // 2. Context + proximity disambiguation across all exact occurrences
  const candidates: number[] = [];
  let pos = 0;
  while ((pos = text.indexOf(needle, pos)) !== -1) {
    candidates.push(pos);
    pos += Math.max(1, needle.length);
  }

  if (candidates.length > 0) {
    let bestPos = candidates[0];
    if (candidates.length > 1) {
      const ctx = getRememberedContext(comment.messageId, anchor);
      let bestScore = -Infinity;
      for (const c of candidates) {
        let score = 0;
        if (ctx?.prefix) {
          const before = text.slice(Math.max(0, c - ctx.prefix.length), c);
          if (before === ctx.prefix) score += 4;
          else if (before.endsWith(ctx.prefix.slice(-8))) score += 2;
        }
        if (ctx?.suffix) {
          const after = text.slice(c + needle.length, c + needle.length + ctx.suffix.length);
          if (after === ctx.suffix) score += 4;
          else if (after.startsWith(ctx.suffix.slice(0, 8))) score += 2;
        }
        if (anchor) {
          // Prefer closest occurrence to stored start offset
          score -= Math.abs(c - anchor.start) * 0.001;
        }
        if (score > bestScore) {
          bestScore = score;
          bestPos = c;
        }
      }
    }
    return offsetToRange(spans, bestPos, bestPos + needle.length);
  }

  // 3. Whitespace-normalized fallback
  const norm = findNormalizedMatch(text, needle);
  if (!norm) return null;
  return offsetToRange(spans, norm.start, norm.end);
}

export function clearInlineCommentHighlights(): void {
  const cssHl =
    typeof CSS !== 'undefined'
      ? (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
      : undefined;
  cssHl?.delete('inline-comment');
}

export function syncInlineCommentHighlights(
  container: HTMLElement | null,
  comments: InlineComment[],
  draftRange?: Range | null,
): void {
  const cssHl =
    typeof CSS !== 'undefined'
      ? (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
      : undefined;
  const HighlightCtor =
    typeof window !== 'undefined'
      ? (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight
      : undefined;
  if (!cssHl || !HighlightCtor) return;

  const ranges: Range[] = [];
  if (container) {
    for (const c of comments) {
      const r = resolveCommentRange(container, c);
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
