import type { AgentView } from './types.ts';

export interface PrLinkMatch {
  host: string;
  owner: string;
  repo: string;
  number: number;
  url: string;
}

export interface BdocLinkMatch {
  slug: string;
  version?: number;
  url: string;
}

export interface FileLocMatch {
  path: string;
  line?: number;
  endLine?: number;
  col?: number;
}

export interface ExtractedFileLoc {
  raw: string;
  match: FileLocMatch;
  start: number;
  end: number;
}

export const MAX_FILE_PATH_LENGTH = 260;

export const PLAIN_FILENAMES = new Set([
  '.gitignore',
  '.npmrc',
  'AGENTS.md',
  'BUILD',
  'BUILD.bazel',
  'CLAUDE.md',
  'Cargo.lock',
  'Cargo.toml',
  'Dockerfile',
  'GNUmakefile',
  'Makefile',
  'README',
  'README.md',
  'WORKSPACE',
  'biome.json',
  'components.json',
  'go.mod',
  'go.sum',
  'npm-shrinkwrap.json',
  'package-lock.json',
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
]);

const KNOWN_FILE_EXTENSIONS = new Set([
  'ts',
  'tsx',
  'mts',
  'cts',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'json',
  'jsonc',
  'json5',
  'md',
  'mdx',
  'markdown',
  'css',
  'scss',
  'sass',
  'less',
  'html',
  'htm',
  'xml',
  'svg',
  'yaml',
  'yml',
  'toml',
  'ini',
  'cfg',
  'conf',
  'env',
  'properties',
  'py',
  'pyi',
  'bzl',
  'rb',
  'go',
  'rs',
  'java',
  'kt',
  'kts',
  'swift',
  'c',
  'h',
  'cc',
  'cpp',
  'cxx',
  'hpp',
  'hxx',
  'cs',
  'php',
  'sh',
  'bash',
  'zsh',
  'fish',
  'sql',
  'graphql',
  'gql',
  'proto',
  'tf',
  'tfvars',
  'hcl',
  'lua',
  'r',
  'ex',
  'exs',
  'erl',
  'hs',
  'scala',
  'clj',
  'cljs',
  'dart',
  'vue',
  'svelte',
  'astro',
  'prisma',
  'dockerfile',
  'mk',
  'cmake',
  'gradle',
  'lock',
  'txt',
  'log',
  'csv',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'ico',
  'pdf',
  'diff',
  'patch',
  'nix',
  'zig',
]);

const PR_URL_RE =
  /^https?:\/\/(?:www\.)?(coinbase\.ghe\.com|github\.com)\/([^/\s]+)\/([^/\s]+)\/pull\/(\d+)(?:[/?#].*)?$/i;

const BDOC_URL_RE =
  /^https?:\/\/(?:www\.)?bdocs\.cbhq\.net\/d\/([a-zA-Z0-9_-]+)(?:\/v\/(\d+|latest))?(?:[/?#].*)?$/i;

const TOSHI_SESSION_RE = /^toshi:\/\/session\/([a-zA-Z0-9_-]+)(?:[/?#].*)?$/i;

const FILE_SUFFIX_RE = /(?::(\d+)(?::(\d+)|-(\d+))?|#L(\d+)(?:-L(\d+))?)$/;
const INVALID_SUFFIX_RE = /(?::[^/]*|#L[^/]*)$/;

function isPositiveSafeInt(n: number): boolean {
  return Number.isSafeInteger(n) && n >= 1;
}

export function parsePrUrl(url: string): PrLinkMatch | null {
  const trimmed = url.trim();
  const m = PR_URL_RE.exec(trimmed);
  if (!m) return null;
  const num = Number(m[4]);
  if (!isPositiveSafeInt(num)) return null;
  const host = m[1].toLowerCase();
  const owner = m[2];
  const repo = m[3];
  return {
    host,
    owner,
    repo,
    number: num,
    url: `https://${host}/${owner}/${repo}/pull/${num}`,
  };
}

export function parseBdocUrl(url: string): BdocLinkMatch | null {
  const trimmed = url.trim();
  const m = BDOC_URL_RE.exec(trimmed);
  if (!m) return null;
  const slug = m[1];
  const rawVersion = m[2];
  let version: number | undefined;
  if (rawVersion && rawVersion.toLowerCase() !== 'latest') {
    const parsed = Number(rawVersion);
    if (!isPositiveSafeInt(parsed)) return null;
    version = parsed;
  }
  const canonicalUrl =
    version !== undefined
      ? `https://bdocs.cbhq.net/d/${slug}/v/${version}`
      : `https://bdocs.cbhq.net/d/${slug}`;
  return {
    slug,
    ...(version !== undefined ? { version } : {}),
    url: canonicalUrl,
  };
}

export function parseToshiSessionUrl(url: string): string | null {
  const m = TOSHI_SESSION_RE.exec(url.trim());
  return m ? m[1] : null;
}

function hasKnownExtension(baseName: string): boolean {
  const dotIdx = baseName.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === baseName.length - 1) return false;
  const ext = baseName.slice(dotIdx + 1).toLowerCase();
  return KNOWN_FILE_EXTENSIONS.has(ext);
}

function isValidLocalFilePath(pathPart: string): boolean {
  if (!pathPart || pathPart.length > MAX_FILE_PATH_LENGTH) return false;
  if (pathPart.startsWith('//') || pathPart.includes('://') || /\s/.test(pathPart)) return false;
  if (!/^[A-Za-z0-9._/@~+-]+$/.test(pathPart)) return false;
  if (pathPart.endsWith('/')) return false;

  const isAbsolute = pathPart.startsWith('/');
  const cleanPath = pathPart.replace(/^\.\//, '');
  const segments = cleanPath.split('/').filter(Boolean);
  if (segments.length === 0) return false;
  if (segments.some((seg) => seg === '..')) return false;

  const base = segments[segments.length - 1];
  const isPlain = PLAIN_FILENAMES.has(base);
  const hasExt = hasKnownExtension(base);

  if (isAbsolute) {
    // Allow extensionless absolute paths with >= 2 segments (e.g. /etc/hosts, /Users/x/bin/toki)
    // as well as single-segment plain filenames or files with known extensions.
    return hasExt || isPlain || segments.length >= 2;
  }

  // Relative paths:
  // - Single filename must be in PLAIN_FILENAMES or have a known extension
  // - Multi-segment path must end in a PLAIN_FILENAMES entry or known extension
  if (isPlain || hasExt) {
    return true;
  }
  return false;
}

export function parseFileLocation(raw: string): FileLocMatch | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_FILE_PATH_LENGTH + 32) return null;
  if (trimmed.includes('://') || trimmed.startsWith('//')) return null;

  let pathPart = trimmed;
  let line: number | undefined;
  let endLine: number | undefined;
  let col: number | undefined;

  const suffixMatch = FILE_SUFFIX_RE.exec(trimmed);
  if (suffixMatch) {
    pathPart = trimmed.slice(0, suffixMatch.index);
    const rawLine = suffixMatch[1] ?? suffixMatch[4];
    const rawCol = suffixMatch[2];
    const rawEndLine = suffixMatch[3] ?? suffixMatch[5];

    const parsedLine = Number(rawLine);
    if (!isPositiveSafeInt(parsedLine)) return null;
    line = parsedLine;

    if (rawCol !== undefined) {
      const parsedCol = Number(rawCol);
      if (!isPositiveSafeInt(parsedCol)) return null;
      col = parsedCol;
    }

    if (rawEndLine !== undefined) {
      const parsedEnd = Number(rawEndLine);
      if (!isPositiveSafeInt(parsedEnd) || parsedEnd < parsedLine) return null;
      endLine = parsedEnd;
    }
  } else if (INVALID_SUFFIX_RE.test(trimmed)) {
    return null;
  }

  if (!isValidLocalFilePath(pathPart)) return null;

  return {
    path: pathPart,
    ...(line !== undefined ? { line } : {}),
    ...(endLine !== undefined ? { endLine } : {}),
    ...(col !== undefined ? { col } : {}),
  };
}

const FILE_CANDIDATE_RE =
  /(^|[\s([{"'`])((?:\/|\.\.?\/)?[A-Za-z0-9._@+-]+(?:\/[A-Za-z0-9._@+-]+)*(?::\d+(?::\d+|-\d+)?|#L\d+(?:-L\d+)?)?)/g;

const TRAILING_PUNCT_RE = /[.,;!?]+$/;

export function extractFileLocations(text: string): ExtractedFileLoc[] {
  const results: ExtractedFileLoc[] = [];
  let m: RegExpExecArray | null;
  FILE_CANDIDATE_RE.lastIndex = 0;

  while ((m = FILE_CANDIDATE_RE.exec(text)) !== null) {
    const lead = m[1];
    let candidate = m[2];
    const start = m.index + lead.length;

    // Skip URLs or tokens immediately preceded by scheme/host characters
    const prev = start > 0 ? text[start - 1] : '';
    if (prev === ':' || prev === '@') continue;
    if (/^(?:https?|toshi|mailto|file):/i.test(candidate)) continue;
    if (text.slice(Math.max(0, start - 8), start).includes('://')) continue;

    // Trim trailing sentence punctuation unless it's part of a valid location
    while (candidate && TRAILING_PUNCT_RE.test(candidate)) {
      if (parseFileLocation(candidate)) break;
      candidate = candidate.slice(0, -1);
    }

    const parsed = parseFileLocation(candidate);
    if (!parsed) continue;

    results.push({
      raw: candidate,
      match: parsed,
      start,
      end: start + candidate.length,
    });
  }

  return results;
}

const SESSION_TOKEN_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{7,}$/;

export function matchUniqueSession(token: string, sessions: AgentView[]): AgentView | null {
  const clean = token.trim().toLowerCase();
  if (!clean) return null;

  // Exact session ID match (handles UUIDs and underscore session IDs of any reasonable length)
  if (/^[a-z0-9][a-z0-9_-]{2,}$/.test(clean)) {
    const exact = sessions.filter((s) => s.id.toLowerCase() === clean);
    if (exact.length === 1) return exact[0];
  }

  // Prefix match for 8-hex / UUID prefixes or underscore session IDs (>= 8 chars)
  if (!SESSION_TOKEN_RE.test(clean)) {
    return null;
  }

  const matches = sessions.filter((s) => s.id.toLowerCase().startsWith(clean));
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Strip standalone `for-eric` lines outside fenced code blocks (backtick and tilde fences).
 */
export function stripForEricMarker(markdown: string): { text: string; hasForEric: boolean } {
  const lines = markdown.split(/\r?\n/);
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
      } else if (
        ch === fenceChar &&
        len >= fenceLen &&
        trimmed === fenceChar.repeat(trimmed.length)
      ) {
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
