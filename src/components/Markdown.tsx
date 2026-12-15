import React, { memo, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import DOMPurify from 'dompurify';
import type { AgentView, PrView } from '../../shared/types.ts';
import {
  extractFileLocations,
  matchUniqueSession,
  parseBdocUrl,
  parseFileLocation,
  parsePrUrl,
  parseToshiSessionUrl,
  type FileLocMatch as ParsedFileLoc,
} from '../../shared/links.ts';
import { parseQuestionBlock } from '../../shared/questions.ts';
import { parseBulletinBlock } from '../../shared/bulletins.ts';
import { tokiClient } from '../api.ts';
import { highlightCode } from '../highlight.ts';
import { detectLanguage } from '../detectLanguage.ts';
import { renderMermaid } from '../mermaid.ts';
import { splitMarkdownBlocks } from '../useStreamReveal.ts';
import { usePresence } from '../usePresence.ts';
import { Badge, Icon } from './icons.tsx';
import './markdown.css';

export interface MarkdownCallbacks {
  sessions: AgentView[];
  prs?: PrView[];
  onOpenSession?: (sessionId: string) => void;
  onOpenFile?: (loc: ParsedFileLoc) => void;
  onOpenBdoc?: (slug: string, version?: number | string) => void;
  onOpenQuestions?: (questionId?: string) => void;
  onOpenBulletin?: (bulletinId?: string) => void;
  onOpenImage?: (src: string, alt?: string) => void;
}

// --- Verified Local File Path Cache (batched in groups of 50, 2,000-entry cache) ---
const MAX_PATH_CACHE = 2000;
const VERIFY_BATCH_SIZE = 50;

const verifiedPathCache = new Map<string, boolean>();
const pendingVerifySet = new Set<string>();
const verifyListeners = new Set<() => void>();
let verifyScheduled = false;

function setCachedPath(path: string, exists: boolean): void {
  if (verifiedPathCache.has(path)) {
    verifiedPathCache.delete(path);
  } else if (verifiedPathCache.size >= MAX_PATH_CACHE) {
    const oldest = verifiedPathCache.keys().next().value;
    if (oldest !== undefined) verifiedPathCache.delete(oldest);
  }
  verifiedPathCache.set(path, exists);
}

function flushPathVerification(): void {
  verifyScheduled = false;
  if (pendingVerifySet.size === 0) return;

  const all = Array.from(pendingVerifySet);
  pendingVerifySet.clear();

  let changed = false;
  for (let i = 0; i < all.length; i += VERIFY_BATCH_SIZE) {
    const batch = all.slice(i, i + VERIFY_BATCH_SIZE);
    const result = tokiClient.verifyFilePaths(batch);
    for (const p of batch) {
      const ok = Boolean(result[p]);
      if (verifiedPathCache.get(p) !== ok) changed = true;
      setCachedPath(p, ok);
    }
  }

  if (changed) {
    for (const fn of verifyListeners) fn();
  }
}

function queuePathVerification(paths: string[]): void {
  let added = false;
  for (const p of paths) {
    if (!p || p.startsWith('/') || verifiedPathCache.has(p) || pendingVerifySet.has(p)) continue;
    pendingVerifySet.add(p);
    added = true;
  }
  if (added && !verifyScheduled) {
    verifyScheduled = true;
    queueMicrotask(flushPathVerification);
  }
}

function isLinkableLocalPath(path: string): boolean {
  if (path.startsWith('/') && !path.startsWith('//')) return true;
  return verifiedPathCache.get(path) === true;
}

function useVerifiedPaths(block: string): number {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const locs = extractFileLocations(block);
    const relativePaths = locs
      .map((l) => l.match.path)
      .filter((p) => !p.startsWith('/'));

    if (relativePaths.length === 0) return;

    const onUpdate = () => setTick((n) => n + 1);
    verifyListeners.add(onUpdate);
    queuePathVerification(relativePaths);
    return () => {
      verifyListeners.delete(onUpdate);
    };
  }, [block]);

  return tick;
}

// --- Inline SVG Sanitization (allows svg + svgFilters + style, rejects external href/url()/@import) ---
const EXTERNAL_URL_FN_RE = /url\(\s*(['"]?)(?!#)/i;
const CSS_IMPORT_RE = /@import\b/i;

function sanitizeInlineSvg(raw: string): string | null {
  const clean = DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['style'],
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
  });

  const doc = new DOMParser().parseFromString(clean, 'image/svg+xml');
  const svgs = doc.querySelectorAll('svg');
  if (svgs.length !== 1) return null;
  const svg = svgs[0];

  // Reject or strip external href/xlink:href, @import, and external url(...)
  const allNodes = [svg, ...Array.from(svg.querySelectorAll('*'))];
  for (const el of allNodes) {
    if (el.tagName.toLowerCase() === 'style') {
      const css = el.textContent ?? '';
      if (CSS_IMPORT_RE.test(css) || EXTERNAL_URL_FN_RE.test(css)) {
        return null;
      }
    }
    const inlineStyle = el.getAttribute('style');
    if (inlineStyle && (CSS_IMPORT_RE.test(inlineStyle) || EXTERNAL_URL_FN_RE.test(inlineStyle))) {
      return null;
    }
    for (const attr of ['href', 'xlink:href']) {
      const val = el.getAttribute(attr);
      if (val && !val.trim().startsWith('#')) {
        return null;
      }
    }
  }

  if (!svg.getAttribute('xmlns')) {
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  if (!svg.getAttribute('width') && svg.getAttribute('viewBox')) {
    const parts = svg.getAttribute('viewBox')!.trim().split(/\s+/);
    if (parts.length === 4) {
      svg.setAttribute('width', parts[2]);
      svg.setAttribute('height', parts[3]);
    }
  }

  return new XMLSerializer().serializeToString(svg);
}

const SVG_PLACEHOLDER_PREFIX = 'TOKIINLINESVGTOKEN';
const SVG_PLACEHOLDER_RE = /TOKIINLINESVGTOKEN(\d+)END/g;

function extractInlineSvgs(block: string): {
  processed: string;
  svgs: string[];
} {
  // Do not extract SVGs inside fenced code blocks
  if (/^\s*(?:`{3,}|~{3,})/.test(block)) {
    return { processed: block, svgs: [] };
  }
  if (!/<svg[\s>]/i.test(block)) {
    return { processed: block, svgs: [] };
  }

  const svgs: string[] = [];
  // Replace inline <svg>...</svg> runs outside backtick inline code spans
  const parts: string[] = [];
  let i = 0;
  let inCode = false;
  let codeTicks = 0;

  while (i < block.length) {
    if (block[i] === '`') {
      let j = i;
      while (j < block.length && block[j] === '`') j++;
      const count = j - i;
      if (!inCode) {
        inCode = true;
        codeTicks = count;
      } else if (count === codeTicks) {
        inCode = false;
      }
      parts.push(block.slice(i, j));
      i = j;
      continue;
    }

    if (!inCode && block[i] === '<' && /^<svg[\s>]/i.test(block.slice(i, i + 8))) {
      const endMatch = /<\/svg\s*>/i.exec(block.slice(i));
      if (endMatch) {
        const endIdx = i + endMatch.index + endMatch[0].length;
        const rawSvg = block.slice(i, endIdx);
        const safe = sanitizeInlineSvg(rawSvg);
        if (safe) {
          const tokenIdx = svgs.length;
          svgs.push(safe);
          parts.push(`${SVG_PLACEHOLDER_PREFIX}${tokenIdx}END`);
          i = endIdx;
          continue;
        }
      }
    }

    parts.push(block[i]);
    i++;
  }

  return { processed: parts.join(''), svgs };
}

// --- Side-by-Side Diff Viewer Modal (Portaled to document.body, split scrolling columns, sticky gutter) ---
interface DiffLine {
  num?: number;
  text: string;
  type: 'ctx' | 'del' | 'add' | 'empty';
}

interface DiffHunk {
  header: string;
  left: DiffLine[];
  right: DiffLine[];
}

function parseUnifiedDiffHunks(code: string): { hunks: DiffHunk[]; widestLine: number } {
  const lines = code.split('\n');
  const hunks: DiffHunk[] = [];
  let current: DiffHunk | null = null;
  let lNum = 1;
  let rNum = 1;
  let widestLine = 1;
  let delBuf: Array<{ num: number; text: string }> = [];
  let addBuf: Array<{ num: number; text: string }> = [];

  const ensureHunk = (header = '') => {
    if (!current) {
      current = { header, left: [], right: [] };
      hunks.push(current);
    }
    return current;
  };

  const flushBuffers = () => {
    if (delBuf.length === 0 && addBuf.length === 0) return;
    const h = ensureHunk();
    const n = Math.max(delBuf.length, addBuf.length);
    for (let i = 0; i < n; i++) {
      const d = delBuf[i];
      const a = addBuf[i];
      if (d) widestLine = Math.max(widestLine, d.num);
      if (a) widestLine = Math.max(widestLine, a.num);
      h.left.push({
        num: d?.num,
        text: d?.text ?? '',
        type: d ? 'del' : 'empty',
      });
      h.right.push({
        num: a?.num,
        text: a?.text ?? '',
        type: a ? 'add' : 'empty',
      });
    }
    delBuf = [];
    addBuf = [];
  };

  for (const line of lines) {
    if (line.startsWith('--- ') || line.startsWith('+++ ') || line.startsWith('diff --git ')) {
      continue;
    }
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      flushBuffers();
      lNum = Number(hunk[1]);
      rNum = Number(hunk[2]);
      current = { header: line, left: [], right: [] };
      hunks.push(current);
      continue;
    }
    if (line.startsWith('-')) {
      delBuf.push({ num: lNum++, text: line.slice(1) });
    } else if (line.startsWith('+')) {
      addBuf.push({ num: rNum++, text: line.slice(1) });
    } else {
      flushBuffers();
      const h = ensureHunk();
      const body = line.startsWith(' ') ? line.slice(1) : line;
      widestLine = Math.max(widestLine, lNum, rNum);
      h.left.push({ num: lNum++, text: body, type: 'ctx' });
      h.right.push({ num: rNum++, text: body, type: 'ctx' });
    }
  }
  flushBuffers();
  return { hunks, widestLine };
}

function SideBySideDiffModal({
  code,
  open,
  onClose,
}: {
  code: string;
  open: boolean;
  onClose: () => void;
}) {
  const { mounted, closing } = usePresence(open);
  const { hunks, widestLine } = useMemo(
    () => (mounted ? parseUnifiedDiffHunks(code) : { hunks: [], widestLine: 1 }),
    [code, mounted],
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted || typeof document === 'undefined') return null;

  const gutterWidth = `${String(widestLine).length}ch`;

  return createPortal(
    <div className={`overlay md-diff-overlay${closing ? ' closing' : ''}`} onClick={onClose}>
      <div
        className={`dialog md-diff-dialog${closing ? ' closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Side-by-Side Diff"
        style={{ ['--md-diff-gutter' as string]: gutterWidth }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-head">
          <h3 className="dialog-title md-diff-title">Side-by-Side Diff</h3>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close diff viewer"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="md-diff-body">
          {hunks.map((hunk, hIdx) => (
            <div key={hIdx} className="md-diff-section">
              {hunk.header && <div className="md-diff-hunk-head">{hunk.header}</div>}
              <div className="md-diff-hunk">
                <div className="md-diff-pane md-diff-pane-left">
                  {hunk.left.map((line, i) => (
                    <div key={i} className={`md-diff-row md-diff-${line.type}`}>
                      <span className="md-diff-ln tabular">{line.num ?? ''}</span>
                      <span className="md-diff-code">{line.text || ' '}</span>
                    </div>
                  ))}
                </div>
                <div className="md-diff-pane md-diff-pane-right">
                  {hunk.right.map((line, i) => (
                    <div key={i} className={`md-diff-row md-diff-${line.type}`}>
                      <span className="md-diff-ln tabular">{line.num ?? ''}</span>
                      <span className="md-diff-code">{line.text || ' '}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// --- Code Block with Shiki toki-light + hljs fallback + Copy + Diff Viewer ---
function CodeBlock({
  code,
  language,
  callbacks,
}: {
  code: string;
  language?: string;
  callbacks: MarkdownCallbacks;
}) {
  const [html, setHtml] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [mermaidSvg, setMermaidSvg] = useState<string | null>(null);
  const [mermaidErr, setMermaidErr] = useState(false);

  const lowerLang = (language || '').toLowerCase();

  useEffect(() => {
    let active = true;
    if (lowerLang === 'question' || lowerLang === 'bulletin') {
      return () => {
        active = false;
      };
    }

    if (lowerLang === 'mermaid') {
      renderMermaid(code)
        .then((svg) => {
          if (active) setMermaidSvg(svg);
        })
        .catch(() => {
          if (active) setMermaidErr(true);
        });
      return () => {
        active = false;
      };
    }

    (async () => {
      let lang = language || '';
      if (!lang) {
        const guessed = await detectLanguage(code);
        if (guessed && active) {
          lang = guessed;
        }
      }
      const rendered = await highlightCode(code, lang);
      if (active) setHtml(rendered);
    })();

    return () => {
      active = false;
    };
  }, [code, language, lowerLang]);

  // Question & Bulletin fenced blocks render as interactive inline cards
  if (lowerLang === 'question') {
    const parsed = parseQuestionBlock(code);
    if (parsed) {
      return (
        <button
          type="button"
          className="inline-card"
          onClick={() => callbacks.onOpenQuestions?.(parsed.id)}
        >
          <div className="inline-card-left">
            <div className="inline-card-icon">
              <Icon name="question" size={16} />
            </div>
            <div>
              <div className="inline-card-title">{parsed.question}</div>
              <div className="inline-card-sub">
                {parsed.options.length} options ·{' '}
                {parsed.multiSelect ? 'Choose any that apply' : 'Single choice'}
              </div>
            </div>
          </div>
          <span className="inline-card-cta">Answer →</span>
        </button>
      );
    }
  }

  if (lowerLang === 'bulletin') {
    const parsed = parseBulletinBlock(code);
    if (parsed) {
      return (
        <button
          type="button"
          className="inline-card"
          onClick={() => callbacks.onOpenBulletin?.(parsed.id)}
        >
          <div className="inline-card-left">
            <div className="inline-card-icon">
              <Icon name="bulletin" size={16} />
            </div>
            <div>
              <div className="inline-card-title">{parsed.title}</div>
              <div className="inline-card-sub">Open in Bulletins reader</div>
            </div>
          </div>
          <span className="inline-card-cta">Read →</span>
        </button>
      );
    }
  }

  if (lowerLang === 'mermaid' && mermaidSvg && !mermaidErr) {
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mermaidSvg)}`;
    return (
      <div className="md-code-block">
        <button
          type="button"
          className="image-open"
          aria-label="Zoom Mermaid diagram"
          onClick={() => callbacks.onOpenImage?.(dataUrl, 'Mermaid diagram')}
        >
          <img src={dataUrl} alt="Mermaid diagram" className="md-diagram-img" />
        </button>
      </div>
    );
  }

  const isDiff = lowerLang === 'diff' || lowerLang === 'patch';

  const onCopy = () => {
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(code)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {
        // Do not mark copied on clipboard failure
      });
  };

  return (
    <>
      <div className="md-code-block">
        {html ? (
          <div className="md-code-pre" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <pre className="md-code-pre">
            <code>{code}</code>
          </pre>
        )}
        <div className="md-code-actions">
          {isDiff && (
            <button
              type="button"
              className="md-code-btn"
              title="Side-by-side diff"
              aria-label="Open side-by-side diff"
              onClick={() => setDiffOpen(true)}
            >
              <Icon name="expand" size={14} />
            </button>
          )}
          <button
            type="button"
            className="md-code-btn"
            title={copied ? 'Copied' : 'Copy code'}
            aria-label={copied ? 'Copied' : 'Copy code'}
            onClick={onCopy}
          >
            <Icon name={copied ? 'check' : 'copy'} size={14} />
          </button>
        </div>
      </div>
      {isDiff && (
        <SideBySideDiffModal code={code} open={diffOpen} onClose={() => setDiffOpen(false)} />
      )}
    </>
  );
}

// --- Smart Text Token Transformer (verified relative + absolute file paths, PRs, sessions, inline SVGs) ---
interface TextTokenHit {
  start: number;
  end: number;
  node: React.ReactNode;
}

function formatFileLinkLabel(loc: ParsedFileLoc): string {
  const parts = loc.path.split('/').filter(Boolean);
  const shortName = parts.length > 2 ? parts.slice(-2).join('/') : loc.path;
  const suffix = loc.line
    ? `:${loc.line}${loc.endLine ? `-${loc.endLine}` : loc.col ? `:${loc.col}` : ''}`
    : '';
  return `${shortName}${suffix}`;
}

function enrichTextNode(
  text: string,
  callbacks: MarkdownCallbacks,
  inlineSvgs: string[],
): React.ReactNode {
  const hits: TextTokenHit[] = [];

  // 1. Inline SVG placeholders
  if (inlineSvgs.length > 0 && text.includes(SVG_PLACEHOLDER_PREFIX)) {
    SVG_PLACEHOLDER_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = SVG_PLACEHOLDER_RE.exec(text)) !== null) {
      const idx = Number(m[1]);
      const svg = inlineSvgs[idx];
      if (!svg) continue;
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      hits.push({
        start: m.index,
        end: m.index + m[0].length,
        node: (
          <button
            key={`svg-${m.index}-${idx}`}
            type="button"
            className="image-open md-inline-svg-btn"
            aria-label="Zoom inline graphic"
            onClick={() => callbacks.onOpenImage?.(dataUrl, 'Inline graphic')}
          >
            <img src={dataUrl} alt="Inline graphic" className="md-inline-svg-img" />
          </button>
        ),
      });
    }
  }

  // 2. Absolute and verified relative/extensionless file locations
  const fileLocs = extractFileLocations(text);
  for (const item of fileLocs) {
    if (!isLinkableLocalPath(item.match.path)) continue;
    hits.push({
      start: item.start,
      end: item.end,
      node: (
        <button
          key={`file-${item.start}-${item.raw}`}
          type="button"
          className="rich-link smart-link smart-link-file"
          title={item.raw}
          onClick={() => callbacks.onOpenFile?.(item.match)}
        >
          <span>{formatFileLinkLabel(item.match)}</span>
        </button>
      ),
    });
  }

  // 3. Unambiguous PR #N / #N and session IDs
  const miscRe =
    /(\bPR\s+#\d+\b|#\d+\b|\b[a-zA-Z0-9][a-zA-Z0-9_-]{7,}\b)/g;
  let m: RegExpExecArray | null;
  while ((m = miscRe.exec(text)) !== null) {
    const token = m[0];
    const start = m.index;
    const end = start + token.length;

    if (token.startsWith('#') || /^PR\s+#/i.test(token)) {
      const prevChar = start > 0 ? text[start - 1] : '';
      const validBoundary = !token.startsWith('#') || !/[A-Za-z0-9_/#-]/.test(prevChar);
      const prNum = Number(token.replace(/^PR\s+/i, '').slice(1));
      const matchingPrs =
        validBoundary && Number.isFinite(prNum) && callbacks.prs?.length
          ? callbacks.prs.filter((p) => p.number === prNum)
          : [];
      if (matchingPrs.length === 1) {
        const pr = matchingPrs[0];
        hits.push({
          start,
          end,
          node: (
            <a
              key={`pr-${start}-${token}`}
              href={pr.url}
              target="_blank"
              rel="noreferrer"
              className="rich-link smart-link smart-link-pr"
              title={`${pr.owner}/${pr.repo} #${pr.number} — ${pr.title}`}
            >
              <Icon name="pr" size={14} />
              <span>PR #{pr.number}</span>
            </a>
          ),
        });
      }
    } else {
      const sess = matchUniqueSession(token, callbacks.sessions);
      if (sess) {
        hits.push({
          start,
          end,
          node: (
            <button
              key={`sess-${start}-${token}`}
              type="button"
              className={`rich-link smart-link smart-link-session${sess.archived ? ' archived' : ''}`}
              onClick={() => callbacks.onOpenSession?.(sess.id)}
            >
              <Badge id={sess.id} isManager={sess.isManager} size={16} />
              <span>{sess.name}</span>
            </button>
          ),
        });
      }
    }
  }

  if (hits.length === 0) return text;

  // Sort by start offset ascending, longest match first on ties, dropping overlaps
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const parts: React.ReactNode[] = [];
  let cursor = 0;

  for (const hit of hits) {
    if (hit.start < cursor) continue;
    if (hit.start > cursor) {
      parts.push(text.slice(cursor, hit.start));
    }
    parts.push(hit.node);
    cursor = hit.end;
  }

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }
  return parts;
}

const SKIP_TRANSFORM_TAGS = new Set(['a', 'button', 'code', 'pre']);

function transformChildren(
  children: React.ReactNode,
  callbacks: MarkdownCallbacks,
  inlineSvgs: string[],
): React.ReactNode {
  return React.Children.map(children, (child) => {
    if (typeof child === 'string') return enrichTextNode(child, callbacks, inlineSvgs);
    if (
      React.isValidElement<{ children?: React.ReactNode }>(child) &&
      typeof child.type === 'string' &&
      !SKIP_TRANSFORM_TAGS.has(child.type) &&
      child.props.children !== undefined
    ) {
      return React.cloneElement(
        child,
        undefined,
        transformChildren(child.props.children, callbacks, inlineSvgs),
      );
    }
    return child;
  });
}

const MarkdownBlock = memo(function MarkdownBlock({
  block,
  callbacks,
  fade,
}: {
  block: string;
  callbacks: MarkdownCallbacks;
  fade?: boolean;
}) {
  // Trigger batched verification for any relative/extensionless file path candidates
  useVerifiedPaths(block);

  // Check standalone inline SVG block
  if (/^\s*<svg[\s>][\s\S]*<\/svg>\s*$/i.test(block)) {
    const safe = sanitizeInlineSvg(block);
    if (safe) {
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safe)}`;
      return (
        <div className={`md-code-block${fade ? ' md-stream-tail' : ''}`}>
          <button
            type="button"
            className="image-open"
            aria-label="Zoom inline graphic"
            onClick={() => callbacks.onOpenImage?.(dataUrl, 'Inline graphic')}
          >
            <img src={dataUrl} alt="Inline graphic" className="md-inline-svg-img" />
          </button>
        </div>
      );
    }
  }

  const { processed, svgs } = useMemo(() => extractInlineSvgs(block), [block]);

  return (
    <div className={fade ? 'md-stream-tail' : undefined}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p({ children }) {
            return <p>{transformChildren(children, callbacks, svgs)}</p>;
          },
          li({ children }) {
            return <li>{transformChildren(children, callbacks, svgs)}</li>;
          },
          td({ children }) {
            return <td>{transformChildren(children, callbacks, svgs)}</td>;
          },
          th({ children }) {
            return <th>{transformChildren(children, callbacks, svgs)}</th>;
          },
          img({ src, alt }) {
            if (!src) return null;
            return (
              <button
                type="button"
                className="image-open md-img-thumb-btn"
                aria-label={alt ? `Zoom ${alt}` : 'Zoom image'}
                onClick={() => callbacks.onOpenImage?.(src, alt)}
              >
                <img src={src} alt={alt ?? ''} className="md-img-thumb" />
              </button>
            );
          },
          a({ href, children }) {
            const url = href ?? '';
            const pr = parsePrUrl(url);
            if (pr) {
              return (
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="rich-link smart-link smart-link-pr"
                  title={`${pr.owner}/${pr.repo} #${pr.number}`}
                >
                  <Icon name="pr" size={14} />
                  <span>PR #{pr.number}</span>
                </a>
              );
            }
            const bdoc = parseBdocUrl(url);
            if (bdoc) {
              return (
                <a
                  href={url}
                  className="rich-link smart-link smart-link-bdoc"
                  title={`bdocs/${bdoc.slug}${bdoc.version !== undefined ? ` (v${bdoc.version})` : ''}`}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                      e.preventDefault();
                      callbacks.onOpenBdoc?.(bdoc.slug, bdoc.version);
                    }
                  }}
                >
                  <Icon name="bulletin" size={14} />
                  <span>bdocs/{bdoc.slug}</span>
                </a>
              );
            }
            const toshiId = parseToshiSessionUrl(url);
            if (toshiId) {
              const sess = callbacks.sessions.find((s) => s.id === toshiId);
              if (sess) {
                return (
                  <button
                    type="button"
                    className={`rich-link smart-link smart-link-session${sess.archived ? ' archived' : ''}`}
                    onClick={() => callbacks.onOpenSession?.(sess.id)}
                  >
                    <Badge id={sess.id} isManager={sess.isManager} size={16} />
                    <span>{sess.name}</span>
                  </button>
                );
              }
            }
            return (
              <a href={url} target="_blank" rel="noreferrer">
                {children}
              </a>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children }) {
            const match = /language-([^\s]+)/.exec(className || '');
            const raw = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || raw.includes('\n');
            if (!isBlock) {
              const loc = parseFileLocation(raw);
              if (loc && isLinkableLocalPath(loc.path)) {
                return (
                  <button
                    type="button"
                    className="rich-link smart-link smart-link-file"
                    title={raw}
                    onClick={() => callbacks.onOpenFile?.(loc)}
                  >
                    <span>{formatFileLinkLabel(loc)}</span>
                  </button>
                );
              }
              const sess = matchUniqueSession(raw, callbacks.sessions);
              if (sess) {
                return (
                  <button
                    type="button"
                    className={`rich-link smart-link smart-link-session${sess.archived ? ' archived' : ''}`}
                    onClick={() => callbacks.onOpenSession?.(sess.id)}
                  >
                    <Badge id={sess.id} isManager={sess.isManager} size={16} />
                    <span>{sess.name}</span>
                  </button>
                );
              }
              return <code>{children}</code>;
            }
            return <CodeBlock code={raw} language={match?.[1]} callbacks={callbacks} />;
          },
        }}
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
});

export function Markdown({
  text,
  callbacks,
  streaming = false,
}: {
  text: string;
  callbacks: MarkdownCallbacks;
  streaming?: boolean;
}) {
  const blocks = useMemo(() => splitMarkdownBlocks(text), [text]);

  return (
    <div className="md">
      {blocks.map((block, idx) => (
        <MarkdownBlock
          key={`${idx}-${idx < blocks.length - 1 ? block.slice(0, 24) : 'tail'}`}
          block={block}
          callbacks={callbacks}
          fade={streaming && idx === blocks.length - 1}
        />
      ))}
    </div>
  );
}
