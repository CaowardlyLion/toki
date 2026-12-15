import { useEffect, useRef, useState } from 'react';

const TAU_MS = 80;
const MIN_RATE_PER_MS = 0.06; // 60 chars/sec = 0.06 chars/ms
const FRAME_CAP_MS = 50;
const LOOKAHEAD = 10;

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Find the character offset in `src` where the last top-level Markdown block begins.
 * Completed preceding blocks are revealed immediately without pacing; only the tail block paces.
 */
function findLastTopLevelBlockStart(src: string): number {
  if (!src) return 0;

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let inSvg = false;
  let blockStart = 0;
  let lastBlockStart = 0;
  let curBlockFirstLine = '';

  let pos = 0;
  const len = src.length;

  while (pos < len) {
    const nl = src.indexOf('\n', pos);
    const lineEnd = nl === -1 ? len : nl;
    const line = src.slice(pos, lineEnd);
    const trimmed = line.trim();
    const nextPos = nl === -1 ? len : nl + 1;

    if (!curBlockFirstLine && trimmed !== '') {
      blockStart = pos;
      curBlockFirstLine = trimmed;
      lastBlockStart = blockStart;
    }

    if (!inSvg) {
      const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
      if (fenceMatch) {
        const ch = fenceMatch[1][0];
        const flen = fenceMatch[1].length;
        if (!inFence) {
          inFence = true;
          fenceChar = ch;
          fenceLen = flen;
        } else if (
          ch === fenceChar &&
          flen >= fenceLen &&
          trimmed === fenceChar.repeat(trimmed.length)
        ) {
          inFence = false;
        }
        pos = nextPos;
        continue;
      }
    }

    if (!inFence) {
      if (/<svg[\s>]/i.test(trimmed)) inSvg = true;
      if (inSvg && /<\/svg>/i.test(trimmed)) {
        inSvg = false;
        pos = nextPos;
        continue;
      }
    }

    if (!inFence && !inSvg && trimmed === '') {
      // Peek at next line for list continuation
      const nextNl = src.indexOf('\n', nextPos);
      const nextLine = nextPos < len ? src.slice(nextPos, nextNl === -1 ? len : nextNl) : undefined;
      const nextIsContinuation =
        nextLine !== undefined &&
        (/^\s{2,}/.test(nextLine) ||
          /^[-*+]\s/.test(nextLine.trim()) ||
          /^\d+\.\s/.test(nextLine.trim()));
      const curIsList =
        curBlockFirstLine !== '' &&
        (/^[-*+]\s/.test(curBlockFirstLine) || /^\d+\.\s/.test(curBlockFirstLine));

      if (!(nextIsContinuation && curIsList)) {
        curBlockFirstLine = '';
      }
    }

    pos = nextPos;
  }

  return lastBlockStart;
}

function safeSliceEnd(text: string, target: number, minAdvancePos: number): number {
  let idx = Math.min(text.length, Math.max(minAdvancePos, Math.floor(target)));
  if (idx >= text.length) return text.length;

  // 10-char word lookahead stopping BEFORE newlines
  const maxScan = Math.min(text.length, idx + LOOKAHEAD);
  for (let i = idx; i < maxScan; i++) {
    const ch = text[i];
    if (ch === '\n') {
      // Stop before newline; snap to end of the word right before \n (unless already at \n)
      if (i > idx) {
        idx = i;
      } else if (target >= idx + 1) {
        idx = i + 1;
      }
      break;
    }
    if (ch === ' ' || ch === '\t') {
      idx = i + 1;
      break;
    }
  }

  // Never split UTF-16 surrogate pairs
  if (idx > 0 && idx < text.length) {
    const code = text.charCodeAt(idx - 1);
    if (code >= 0xd800 && code <= 0xdbff) {
      idx += 1;
    }
  }

  // Never split backslash escapes (count consecutive trailing backslashes)
  if (idx > 0 && idx < text.length) {
    let slashes = 0;
    for (let j = idx - 1; j >= 0 && text[j] === '\\'; j--) {
      slashes += 1;
    }
    if (slashes % 2 === 1) {
      idx += 1;
      if (idx > 0 && idx < text.length) {
        const code = text.charCodeAt(idx - 1);
        if (code >= 0xd800 && code <= 0xdbff) {
          idx += 1;
        }
      }
    }
  }

  return Math.min(text.length, idx);
}

export function useStreamReveal(targetText: string, active: boolean): string {
  const [reduced, setReduced] = useState<boolean>(readReducedMotion);
  const [displayed, setDisplayed] = useState<string>(() =>
    !active || readReducedMotion() ? targetText : '',
  );
  const posRef = useRef<number>(!active || readReducedMotion() ? targetText.length : 0);
  const targetRef = useRef<string>(targetText);
  targetRef.current = targetText;

  // Subscribe to prefers-reduced-motion changes so toggling mid-stream bypasses pacing immediately
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => {
      setReduced(e.matches);
      if (e.matches) {
        posRef.current = targetRef.current.length;
        setDisplayed(targetRef.current);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!active || reduced) {
      posRef.current = targetText.length;
      setDisplayed(targetText);
      return;
    }

    if (targetText.length < posRef.current) {
      posRef.current = 0;
      setDisplayed('');
    }

    // Completed top-level blocks reveal immediately; only the last top-level block is paced
    const tailStart = findLastTopLevelBlockStart(targetText);
    if (posRef.current < tailStart) {
      posRef.current = tailStart;
      setDisplayed(targetText.slice(0, tailStart));
    }

    if (posRef.current >= targetText.length) {
      return;
    }

    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const full = targetRef.current;
      const clampedDt = Math.min(FRAME_CAP_MS, Math.max(0, now - last));
      last = now;

      const blockStart = findLastTopLevelBlockStart(full);
      if (posRef.current < blockStart) {
        posRef.current = blockStart;
      }

      if (posRef.current < full.length) {
        const backlog = full.length - posRef.current;
        const advance = Math.max(
          backlog * (1 - Math.exp(-clampedDt / TAU_MS)),
          MIN_RATE_PER_MS * clampedDt,
        );
        const nextFloat = posRef.current + advance;
        const nextIdx = safeSliceEnd(full, nextFloat, posRef.current);
        if (nextIdx > posRef.current) {
          posRef.current = nextIdx;
          setDisplayed(full.slice(0, nextIdx));
        }
        if (posRef.current < full.length) {
          raf = requestAnimationFrame(step);
        }
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [targetText, active, reduced]);

  return !active || reduced ? targetText : displayed;
}

export const useSmoothedStream = useStreamReveal;

/**
 * Splits streaming Markdown at top-level blank lines while keeping fenced blocks,
 * inline SVGs, and list/indented continuations intact so completed blocks memoize cleanly.
 */
export function splitMarkdownBlocks(src: string): string[] {
  const lines = src.split('\n');
  const blocks: string[] = [];
  let buf: string[] = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let inSvg = false;

  const flush = () => {
    if (buf.length > 0) {
      const joined = buf.join('\n').trim();
      if (joined) blocks.push(joined);
      buf = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!inSvg) {
      const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
      if (fenceMatch) {
        const ch = fenceMatch[1][0];
        const len = fenceMatch[1].length;
        if (!inFence) {
          inFence = true;
          fenceChar = ch;
          fenceLen = len;
        } else if (
          ch === fenceChar &&
          len >= fenceLen &&
          trimmed === fenceChar.repeat(trimmed.length)
        ) {
          inFence = false;
        }
        buf.push(line);
        continue;
      }
    }

    if (!inFence) {
      if (/<svg[\s>]/i.test(trimmed)) inSvg = true;
      if (inSvg && /<\/svg>/i.test(trimmed)) {
        buf.push(line);
        inSvg = false;
        continue;
      }
    }

    if (!inFence && !inSvg && trimmed === '') {
      const next = lines[i + 1];
      const nextIsContinuation =
        next !== undefined &&
        (/^\s{2,}/.test(next) || /^[-*+]\s/.test(next.trim()) || /^\d+\.\s/.test(next.trim()));
      if (
        nextIsContinuation &&
        buf.length > 0 &&
        (/^[-*+]\s/.test(buf[0].trim()) || /^\d+\.\s/.test(buf[0].trim()))
      ) {
        buf.push(line);
        continue;
      }
      flush();
      continue;
    }

    buf.push(line);
  }
  flush();
  return blocks;
}
