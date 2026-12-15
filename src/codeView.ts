export const MAX_IN_FILE_MATCHES = 5_000;

export interface InFileMatch {
  line: number;
  start: number;
  end: number;
}

export interface InFileSearchOptions {
  regex: boolean;
  caseSensitive?: boolean;
  maxMatches?: number;
}

export interface InFileSearchResult {
  matches: InFileMatch[];
  regexError: string | null;
  truncated: boolean;
}

/**
 * Smart-case: case-insensitive if query is all lowercase unless caseSensitive is explicitly true.
 */
export function isSmartCaseSensitive(query: string, caseSensitive?: boolean): boolean {
  if (caseSensitive === true) return true;
  return query !== query.toLowerCase();
}

export function findMatchesInLines(
  lines: string[],
  query: string,
  opts: InFileSearchOptions,
): InFileSearchResult {
  if (!query) {
    return { matches: [], regexError: null, truncated: false };
  }

  const maxMatches = opts.maxMatches ?? MAX_IN_FILE_MATCHES;
  const sensitive = isSmartCaseSensitive(query, opts.caseSensitive);
  const matches: InFileMatch[] = [];

  if (opts.regex) {
    let re: RegExp;
    try {
      re = new RegExp(query, sensitive ? 'g' : 'gi');
    } catch (err) {
      return {
        matches: [],
        regexError: err instanceof Error ? err.message : 'Invalid regular expression',
        truncated: false,
      };
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(line)) !== null) {
        if (m[0].length === 0) {
          re.lastIndex += 1;
          if (re.lastIndex > line.length) break;
          continue;
        }
        matches.push({ line: i, start: m.index, end: m.index + m[0].length });
        if (matches.length >= maxMatches) {
          return { matches, regexError: null, truncated: true };
        }
      }
    }

    return { matches, regexError: null, truncated: false };
  }

  const needle = sensitive ? query : query.toLowerCase();
  const step = Math.max(1, needle.length);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const hay = sensitive ? line : line.toLowerCase();
    let from = 0;
    while (from <= hay.length - needle.length) {
      const idx = hay.indexOf(needle, from);
      if (idx === -1) break;
      matches.push({ line: i, start: idx, end: idx + query.length });
      if (matches.length >= maxMatches) {
        return { matches, regexError: null, truncated: true };
      }
      from = idx + step;
    }
  }

  return { matches, regexError: null, truncated: false };
}

export interface LineMatchRange {
  start: number;
  end: number;
  active?: boolean;
}

export interface LineSegment {
  text: string;
  start: number;
  end: number;
  match: boolean;
  activeMatch: boolean;
  cursor: boolean;
}

/**
 * Split a line into non-overlapping segments covering exact search match ranges
 * AND the single character at cursorCol (for the character-level Vim cursor).
 */
export function segmentLine(
  text: string,
  lineMatches: LineMatchRange[],
  cursorCol?: number,
): LineSegment[] {
  const len = text.length;
  if (len === 0) {
    if (cursorCol !== undefined && cursorCol >= 0) {
      return [
        {
          text: ' ',
          start: 0,
          end: 1,
          match: false,
          activeMatch: false,
          cursor: true,
        },
      ];
    }
    return [];
  }

  const clampedCursor =
    cursorCol !== undefined && cursorCol >= 0
      ? Math.min(cursorCol, len - 1)
      : undefined;

  const validMatches: LineMatchRange[] = [];
  const cuts = new Set<number>([0, len]);

  for (const m of lineMatches) {
    const start = Math.max(0, Math.min(len, m.start));
    const end = Math.max(0, Math.min(len, m.end));
    if (end > start) {
      validMatches.push({ start, end, active: m.active });
      cuts.add(start);
      cuts.add(end);
    }
  }

  if (clampedCursor !== undefined) {
    cuts.add(clampedCursor);
    cuts.add(clampedCursor + 1);
  }

  const sorted = Array.from(cuts).sort((a, b) => a - b);
  const segments: LineSegment[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (end <= start) continue;

    let match = false;
    let activeMatch = false;
    for (const m of validMatches) {
      if (m.start <= start && m.end >= end) {
        match = true;
        if (m.active) activeMatch = true;
      }
    }

    const cursor =
      clampedCursor !== undefined && start === clampedCursor && end === clampedCursor + 1;

    segments.push({
      text: text.slice(start, end),
      start,
      end,
      match,
      activeMatch,
      cursor,
    });
  }

  return segments;
}

// --- Vim Motion Engine ---

export const MAX_VIM_COUNT_DIGITS = 6;
export const MAX_VIM_COUNT = 999_999;

export interface VimCursorState {
  line: number;
  col: number;
  desiredCol: number;
  count: string;
  pendingG: boolean;
}

export interface VimMotionInput {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  visibleLines: number;
}

export interface VimMotionResult {
  state: VimCursorState;
  handled: boolean;
  moved: boolean;
  clearedPending: boolean;
}

export function createVimCursorState(line = 0, col = 0): VimCursorState {
  return {
    line: Math.max(0, line),
    col: Math.max(0, col),
    desiredCol: Math.max(0, col),
    count: '',
    pendingG: false,
  };
}

function charClass(ch: string): 0 | 1 | 2 {
  if (/\s/.test(ch)) return 0;
  if (/[A-Za-z0-9_]/.test(ch)) return 1;
  return 2;
}

function maxColForLine(lines: string[], lineIdx: number): number {
  const text = lines[lineIdx] ?? '';
  return Math.max(0, text.length - 1);
}

function clampColForLine(lines: string[], lineIdx: number, col: number): number {
  return Math.max(0, Math.min(maxColForLine(lines, lineIdx), col));
}

function stepWordForward(lines: string[], startLine: number, startCol: number): [number, number] {
  const lastLine = lines.length - 1;
  let line = startLine;
  let col = startCol;
  const curText = lines[line] ?? '';

  if (curText.length > 0 && col < curText.length) {
    const startCls = charClass(curText[col]);
    if (startCls !== 0) {
      while (col < curText.length && charClass(curText[col]) === startCls) {
        col += 1;
      }
    }
    while (col < curText.length && charClass(curText[col]) === 0) {
      col += 1;
    }
    if (col < curText.length) {
      return [line, col];
    }
  }

  // Advance across line boundaries
  while (line < lastLine) {
    line += 1;
    const text = lines[line] ?? '';
    if (text.length === 0) {
      return [line, 0];
    }
    col = 0;
    while (col < text.length && charClass(text[col]) === 0) {
      col += 1;
    }
    if (col < text.length) {
      return [line, col];
    }
  }

  return [lastLine, maxColForLine(lines, lastLine)];
}

function stepWordBackward(lines: string[], startLine: number, startCol: number): [number, number] {
  let line = startLine;
  let col = startCol;

  // Move one position left (crossing to previous line if at col 0)
  if (col > 0) {
    col -= 1;
  } else if (line > 0) {
    line -= 1;
    const prevText = lines[line] ?? '';
    if (prevText.length === 0) {
      return [line, 0];
    }
    col = prevText.length - 1;
  } else {
    return [0, 0];
  }

  // Skip whitespace backward across line boundaries (stopping on empty lines)
  while (true) {
    const text = lines[line] ?? '';
    if (text.length === 0) {
      return [line, 0];
    }
    while (col >= 0 && charClass(text[col]) === 0) {
      col -= 1;
    }
    if (col >= 0) {
      const cls = charClass(text[col]);
      while (col > 0 && charClass(text[col - 1]) === cls) {
        col -= 1;
      }
      return [line, col];
    }
    if (line === 0) {
      return [0, 0];
    }
    line -= 1;
    const prev = lines[line] ?? '';
    col = prev.length - 1;
  }
}

function stepWordEnd(lines: string[], startLine: number, startCol: number): [number, number] {
  const lastLine = lines.length - 1;
  let line = startLine;
  let col = startCol;
  const curText = lines[line] ?? '';

  // Advance at least 1 position
  if (col + 1 < curText.length) {
    col += 1;
  } else if (line < lastLine) {
    line += 1;
    col = 0;
  } else {
    return [lastLine, maxColForLine(lines, lastLine)];
  }

  // Skip whitespace & empty lines forward
  while (line <= lastLine) {
    const text = lines[line] ?? '';
    while (col < text.length && charClass(text[col]) === 0) {
      col += 1;
    }
    if (col < text.length) {
      const cls = charClass(text[col]);
      while (col + 1 < text.length && charClass(text[col + 1]) === cls) {
        col += 1;
      }
      return [line, col];
    }
    if (line === lastLine) {
      return [lastLine, maxColForLine(lines, lastLine)];
    }
    line += 1;
    col = 0;
  }

  return [lastLine, maxColForLine(lines, lastLine)];
}

export function applyVimMotion(
  lines: string[],
  state: VimCursorState,
  input: VimMotionInput,
): VimMotionResult {
  const { key, ctrlKey = false, metaKey = false, altKey = false, visibleLines } = input;

  if (key === 'Escape') {
    if (state.count.length > 0 || state.pendingG) {
      return {
        state: { ...state, count: '', pendingG: false },
        handled: true,
        moved: false,
        clearedPending: true,
      };
    }
    return { state, handled: false, moved: false, clearedPending: false };
  }

  if (lines.length === 0 || metaKey || altKey) {
    return { state, handled: false, moved: false, clearedPending: false };
  }

  const lastLine = lines.length - 1;
  const clampLine = (l: number) => Math.max(0, Math.min(lastLine, l));
  const curLine = clampLine(state.line);
  const curCol = clampColForLine(lines, curLine, state.col);
  const hasCount = state.count.length > 0;
  const parsedCount = hasCount
    ? Math.min(MAX_VIM_COUNT, Math.max(1, Number(state.count)))
    : 1;

  // Ctrl-d / Ctrl-u half-page jumps using visible viewport line count
  if (ctrlKey) {
    const lower = key.toLowerCase();
    if (lower === 'd' || lower === 'u') {
      const halfPage = Math.max(1, Math.floor(Math.max(1, visibleLines) / 2));
      const delta = hasCount ? parsedCount : halfPage;
      const nextLine = clampLine(lower === 'd' ? curLine + delta : curLine - delta);
      const nextCol = clampColForLine(lines, nextLine, state.desiredCol);
      return {
        state: {
          line: nextLine,
          col: nextCol,
          desiredCol: state.desiredCol,
          count: '',
          pendingG: false,
        },
        handled: true,
        moved: nextLine !== curLine || nextCol !== curCol,
        clearedPending: false,
      };
    }
    return { state, handled: false, moved: false, clearedPending: false };
  }

  // 6-digit numeric count prefix (1-999999)
  if (/^[1-9]$/.test(key) || (key === '0' && state.count.length > 0)) {
    const nextCount = (state.count + key).slice(0, MAX_VIM_COUNT_DIGITS);
    return {
      state: { ...state, count: nextCount, pendingG: false },
      handled: true,
      moved: false,
      clearedPending: false,
    };
  }

  // `g` / `gg`
  if (key === 'g') {
    if (state.pendingG) {
      const nextLine = hasCount ? clampLine(parsedCount - 1) : 0;
      return {
        state: {
          line: nextLine,
          col: 0,
          desiredCol: 0,
          count: '',
          pendingG: false,
        },
        handled: true,
        moved: nextLine !== curLine || curCol !== 0,
        clearedPending: false,
      };
    }
    return {
      state: { ...state, pendingG: true },
      handled: true,
      moved: false,
      clearedPending: false,
    };
  }

  // Any non-g key cancels a pending `g`
  const baseCleared: VimCursorState = {
    line: curLine,
    col: curCol,
    desiredCol: state.desiredCol,
    count: '',
    pendingG: false,
  };

  switch (key) {
    case 'G': {
      const nextLine = hasCount ? clampLine(parsedCount - 1) : lastLine;
      return {
        state: { ...baseCleared, line: nextLine, col: 0, desiredCol: 0 },
        handled: true,
        moved: nextLine !== curLine || curCol !== 0,
        clearedPending: false,
      };
    }
    case 'j': {
      const nextLine = clampLine(curLine + parsedCount);
      const nextCol = clampColForLine(lines, nextLine, state.desiredCol);
      return {
        state: { ...baseCleared, line: nextLine, col: nextCol },
        handled: true,
        moved: nextLine !== curLine || nextCol !== curCol,
        clearedPending: false,
      };
    }
    case 'k': {
      const nextLine = clampLine(curLine - parsedCount);
      const nextCol = clampColForLine(lines, nextLine, state.desiredCol);
      return {
        state: { ...baseCleared, line: nextLine, col: nextCol },
        handled: true,
        moved: nextLine !== curLine || nextCol !== curCol,
        clearedPending: false,
      };
    }
    case 'h': {
      const nextCol = Math.max(0, curCol - parsedCount);
      return {
        state: { ...baseCleared, col: nextCol, desiredCol: nextCol },
        handled: true,
        moved: nextCol !== curCol,
        clearedPending: false,
      };
    }
    case 'l': {
      const nextCol = Math.min(maxColForLine(lines, curLine), curCol + parsedCount);
      return {
        state: { ...baseCleared, col: nextCol, desiredCol: nextCol },
        handled: true,
        moved: nextCol !== curCol,
        clearedPending: false,
      };
    }
    case '0': {
      return {
        state: { ...baseCleared, col: 0, desiredCol: 0 },
        handled: true,
        moved: curCol !== 0,
        clearedPending: false,
      };
    }
    case '$': {
      const nextLine = hasCount ? clampLine(curLine + parsedCount - 1) : curLine;
      const nextCol = maxColForLine(lines, nextLine);
      return {
        state: {
          ...baseCleared,
          line: nextLine,
          col: nextCol,
          desiredCol: Number.MAX_SAFE_INTEGER,
        },
        handled: true,
        moved: nextLine !== curLine || nextCol !== curCol,
        clearedPending: false,
      };
    }
    case 'w': {
      let l = curLine;
      let c = curCol;
      const steps = Math.min(parsedCount, lines.length * 16 + 256);
      for (let i = 0; i < steps; i++) {
        const [nl, nc] = stepWordForward(lines, l, c);
        if (nl === l && nc === c) break;
        l = nl;
        c = nc;
      }
      return {
        state: { ...baseCleared, line: l, col: c, desiredCol: c },
        handled: true,
        moved: l !== curLine || c !== curCol,
        clearedPending: false,
      };
    }
    case 'b': {
      let l = curLine;
      let c = curCol;
      const steps = Math.min(parsedCount, lines.length * 16 + 256);
      for (let i = 0; i < steps; i++) {
        const [nl, nc] = stepWordBackward(lines, l, c);
        if (nl === l && nc === c) break;
        l = nl;
        c = nc;
      }
      return {
        state: { ...baseCleared, line: l, col: c, desiredCol: c },
        handled: true,
        moved: l !== curLine || c !== curCol,
        clearedPending: false,
      };
    }
    case 'e': {
      let l = curLine;
      let c = curCol;
      const steps = Math.min(parsedCount, lines.length * 16 + 256);
      for (let i = 0; i < steps; i++) {
        const [nl, nc] = stepWordEnd(lines, l, c);
        if (nl === l && nc === c) break;
        l = nl;
        c = nc;
      }
      return {
        state: { ...baseCleared, line: l, col: c, desiredCol: c },
        handled: true,
        moved: l !== curLine || c !== curCol,
        clearedPending: false,
      };
    }
    default: {
      if (state.pendingG) {
        return {
          state: { ...state, pendingG: false, count: '' },
          handled: false,
          moved: false,
          clearedPending: true,
        };
      }
      return { state, handled: false, moved: false, clearedPending: false };
    }
  }
}

// --- True Subsequence Fuzzy Path Matcher ---

export interface FuzzyMatchResult {
  matched: boolean;
  score: number;
  indices: number[];
}

export function fuzzyMatchPath(path: string, query: string): FuzzyMatchResult {
  const q = query.trim();
  if (!q) {
    return { matched: true, score: 0, indices: [] };
  }

  const n = path.length;
  const m = q.length;
  if (m > n) {
    return { matched: false, score: -Infinity, indices: [] };
  }

  const pLower = path.toLowerCase();
  const qLower = q.toLowerCase();

  // Fast subsequence existence check
  let qi = 0;
  for (let pi = 0; pi < n && qi < m; pi++) {
    if (pLower[pi] === qLower[qi]) qi += 1;
  }
  if (qi < m) {
    return { matched: false, score: -Infinity, indices: [] };
  }

  // Optimal alignment via DP for crisp path/basename/boundary ranking
  const lastSlash = path.lastIndexOf('/');
  const basenameStart = lastSlash + 1;

  const charBonus = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let b = 0;
    if (i === 0) {
      b += 14;
    } else {
      const prev = path[i - 1];
      if (prev === '/') b += 14;
      else if (prev === '-' || prev === '_' || prev === '.' || prev === ' ') b += 10;
      else if (prev >= 'a' && prev <= 'z' && path[i] >= 'A' && path[i] <= 'Z') b += 8;
    }
    if (i >= basenameStart) b += 6;
    charBonus[i] = b;
  }

  const NEG_INF = -1e9;
  // dp[i * n + j] = best score matching q[0..i] ending at path[j]
  const dp = new Float64Array(m * n).fill(NEG_INF);
  const parent = new Int32Array(m * n).fill(-1);

  for (let j = 0; j < n; j++) {
    if (pLower[j] === qLower[0]) {
      const exactCase = path[j] === q[0] ? 2 : 0;
      dp[j] = charBonus[j] + exactCase - j * 0.15;
    }
  }

  for (let i = 1; i < m; i++) {
    let bestPrev = NEG_INF;
    let bestPrevIdx = -1;
    const rowOff = i * n;
    const prevRowOff = (i - 1) * n;

    for (let j = i; j < n; j++) {
      // Transition from j-1 (consecutive) vs best earlier match
      const prevDirect = dp[prevRowOff + (j - 1)];
      const prevGapScore = bestPrev - (j - 1 - bestPrevIdx) * 0.6;
      if (prevDirect > prevGapScore) {
        bestPrev = prevDirect;
        bestPrevIdx = j - 1;
      }

      if (pLower[j] !== qLower[i]) continue;

      const exactCase = path[j] === q[i] ? 2 : 0;
      let score = NEG_INF;
      let from = -1;

      if (prevDirect > NEG_INF / 2) {
        score = prevDirect + 12 + charBonus[j] + exactCase;
        from = j - 1;
      }

      if (bestPrevIdx >= 0 && bestPrevIdx !== j - 1 && bestPrev > NEG_INF / 2) {
        const gap = j - bestPrevIdx - 1;
        const cand = bestPrev - gap * 0.6 + charBonus[j] + exactCase;
        if (cand > score) {
          score = cand;
          from = bestPrevIdx;
        }
      }

      dp[rowOff + j] = score;
      parent[rowOff + j] = from;
    }
  }

  let bestEnd = -1;
  let bestScore = NEG_INF;
  const lastRow = (m - 1) * n;
  for (let j = m - 1; j < n; j++) {
    if (dp[lastRow + j] > bestScore) {
      bestScore = dp[lastRow + j];
      bestEnd = j;
    }
  }

  if (bestEnd === -1) {
    return { matched: false, score: -Infinity, indices: [] };
  }

  const indices = new Array<number>(m);
  let cur = bestEnd;
  for (let i = m - 1; i >= 0; i--) {
    indices[i] = cur;
    cur = parent[i * n + cur];
  }

  // Slight preference for shorter paths and exact basename starts
  const finalScore = bestScore - n * 0.05 + (indices[0] === basenameStart ? 8 : 0);

  return {
    matched: true,
    score: finalScore,
    indices,
  };
}
