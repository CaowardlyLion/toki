import type { AgentSession } from './types.ts';

export interface PrLinkMatch {
  host: string;
  owner: string;
  repo: string;
  number: number;
  url: string;
}

export interface BdocLinkMatch {
  slug: string;
  version?: string;
  url: string;
}

export interface FileLocMatch {
  path: string;
  line?: number;
  endLine?: number;
  col?: number;
}

const PR_URL_RE = /^https:\/\/(coinbase\.ghe\.com|github\.com)\/([^/\s]+)\/([^/\s]+)\/pull\/(\d+)(?:[/?#].*)?$/;
const BDOC_URL_RE = /^https:\/\/bdocs\.cbhq\.net\/d\/([a-zA-Z0-9_-]+)(?:\/v\/(\d+|latest))?(?:[?#].*)?$/;
const TOSHI_SESSION_RE = /^toshi:\/\/session\/([a-zA-Z0-9-]+)$/;
const FILE_LOC_RE = /^(\/[A-Za-z0-9._/-]+)(?::(\d+)(?::(\d+)|-(\d+))?|#L(\d+)(?:-L(\d+))?)?$/;

export function parsePrUrl(url: string): PrLinkMatch | null {
  const m = PR_URL_RE.exec(url.trim());
  if (!m) return null;
  return {
    host: m[1],
    owner: m[2],
    repo: m[3],
    number: Number(m[4]),
    url: url.trim(),
  };
}

export function parseBdocUrl(url: string): BdocLinkMatch | null {
  const m = BDOC_URL_RE.exec(url.trim());
  if (!m) return null;
  return {
    slug: m[1],
    version: m[2],
    url: url.trim(),
  };
}

export function parseToshiSessionUrl(url: string): string | null {
  const m = TOSHI_SESSION_RE.exec(url.trim());
  return m ? m[1] : null;
}

export function parseFileLocation(raw: string): FileLocMatch | null {
  const m = FILE_LOC_RE.exec(raw.trim());
  if (!m) return null;
  const path = m[1];
  if (path.length < 3 || path.startsWith('//')) return null;
  const line = m[2] ? Number(m[2]) : m[5] ? Number(m[5]) : undefined;
  const col = m[3] ? Number(m[3]) : undefined;
  const endLine = m[4] ? Number(m[4]) : m[6] ? Number(m[6]) : undefined;
  return { path, line, endLine, col };
}

export function matchUniqueSession(token: string, sessions: AgentSession[]): AgentSession | null {
  const clean = token.trim().toLowerCase();
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$/.test(clean)) {
    return null;
  }
  const matches = sessions.filter((s) => s.id.toLowerCase().startsWith(clean));
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Strip standalone `for-eric` lines outside fenced code blocks.
 */
export function stripForEricMarker(markdown: string): { text: string; hasForEric: boolean } {
  const lines = markdown.split('\n');
  const out: string[] = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let hasForEric = false;

  for (const line of lines) {
    const trimmed = line.trim();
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
      out.push(line);
      continue;
    }
    if (!inFence && trimmed === 'for-eric') {
      hasForEric = true;
      continue;
    }
    out.push(line);
  }

  return { text: out.join('\n').trim(), hasForEric };
}
