import { useEffect, useRef, useState } from 'react';

const TAU_MS = 80;
const MIN_CPS = 60;
const FRAME_CAP_MS = 50;
const LOOKAHEAD = 10;

function safeSliceEnd(text: string, target: number): number {
  let idx = Math.min(text.length, Math.max(0, Math.floor(target)));
  if (idx >= text.length) return text.length;

  // Snap to word boundary within 10-char lookahead
  const maxScan = Math.min(text.length, idx + LOOKAHEAD);
  for (let i = idx; i < maxScan; i++) {
    const ch = text[i];
    if (ch === ' ' || ch === '\n' || ch === '\t') {
      idx = i + 1;
      break;
    }
  }

  // Avoid splitting surrogate pair
  if (idx > 0 && idx < text.length) {
    const code = text.charCodeAt(idx - 1);
    if (code >= 0xd800 && code <= 0xdbff) {
      idx += 1;
    }
  }

  // Avoid splitting trailing backslash escape
  if (idx > 0 && idx < text.length && text[idx - 1] === '\\') {
    idx += 1;
  }

  return Math.min(text.length, idx);
}

export function useSmoothedStream(targetText: string, active: boolean): string {
  const [displayed, setDisplayed] = useState(active ? '' : targetText);
  const posRef = useRef(active ? 0 : targetText.length);
  const targetRef = useRef(targetText);
  targetRef.current = targetText;

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!active || reduced) {
      posRef.current = targetText.length;
      setDisplayed(targetText);
      return;
    }

    if (targetText.length < posRef.current) {
      posRef.current = 0;
      setDisplayed('');
    }

    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const full = targetRef.current;
      const dt = Math.min(FRAME_CAP_MS, Math.max(0, now - last));
      last = now;

      if (posRef.current < full.length) {
        const remaining = full.length - posRef.current;
        const expAdvance = remaining * (1 - Math.exp(-dt / TAU_MS));
        const floorAdvance = (MIN_CPS * dt) / 1000;
        const nextFloat = posRef.current + Math.max(expAdvance, floorAdvance);
        const nextIdx = safeSliceEnd(full, nextFloat);
        if (nextIdx > posRef.current) {
          posRef.current = nextIdx;
          setDisplayed(full.slice(0, nextIdx));
        }
        raf = requestAnimationFrame(step);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [targetText, active]);

  return displayed;
}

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
        } else if (ch === fenceChar && len >= fenceLen && trimmed === fenceChar.repeat(trimmed.length)) {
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
        next !== undefined && (/^\s{2,}/.test(next) || /^[-*+]\s/.test(next.trim()) || /^\d+\.\s/.test(next.trim()));
      if (nextIsContinuation && buf.length > 0 && (/^[-*+]\s/.test(buf[0].trim()) || /^\d+\.\s/.test(buf[0].trim()))) {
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
