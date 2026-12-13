import React, { memo, useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { AgentSession, PullRequest } from '../../shared/types.ts';
import {
  matchUniqueSession,
  parseBdocUrl,
  parseFileLocation,
  parsePrUrl,
  parseToshiSessionUrl,
  type FileLocMatch as ParsedFileLoc,
} from '../../shared/links.ts';
import { parseQuestionBlock } from '../../shared/questions.ts';
import { parseBulletinBlock } from '../../shared/bulletins.ts';
import { highlightCode } from '../highlight.ts';
import { detectLanguage } from '../detectLanguage.ts';
import { renderMermaid, sanitizeSvg } from '../mermaid.ts';
import { splitMarkdownBlocks } from '../useStreamReveal.ts';
import { usePresence } from '../usePresence.ts';
import { Badge, Icon } from './Icons.tsx';
import './markdown.css';

export interface MarkdownCallbacks {
  sessions: AgentSession[];
  prs?: PullRequest[];
  onOpenSession?: (sessionId: string) => void;
  onOpenFile?: (loc: ParsedFileLoc) => void;
  onOpenBdoc?: (slug: string, version?: string) => void;
  onOpenQuestions?: (questionId?: string) => void;
  onOpenBulletin?: (bulletinId?: string) => void;
  onOpenImage?: (src: string, alt?: string) => void;
}

// --- Side-by-Side Diff Viewer Portal ---
interface DiffRow {
  leftNum?: number;
  leftText: string;
  leftType: 'ctx' | 'del' | 'empty' | 'hunk';
  rightNum?: number;
  rightText: string;
  rightType: 'ctx' | 'add' | 'empty' | 'hunk';
}

function parseUnifiedDiff(code: string): DiffRow[] {
  const lines = code.split('\n');
  const rows: DiffRow[] = [];
  let lNum = 1;
  let rNum = 1;
  let delBuf: Array<{ num: number; text: string }> = [];
  let addBuf: Array<{ num: number; text: string }> = [];

  const flushBuffers = () => {
    const n = Math.max(delBuf.length, addBuf.length);
    for (let i = 0; i < n; i++) {
      const d = delBuf[i];
      const a = addBuf[i];
      rows.push({
        leftNum: d?.num,
        leftText: d?.text ?? '',
        leftType: d ? 'del' : 'empty',
        rightNum: a?.num,
        rightText: a?.text ?? '',
        rightType: a ? 'add' : 'empty',
      });
    }
    delBuf = [];
    addBuf = [];
  };

  for (const line of lines) {
    if (line.startsWith('--- ') || line.startsWith('+++ ')) continue;
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      flushBuffers();
      lNum = Number(hunk[1]);
      rNum = Number(hunk[2]);
      rows.push({
        leftText: line,
        leftType: 'hunk',
        rightText: line,
        rightType: 'hunk',
      });
      continue;
    }
    if (line.startsWith('-')) {
      delBuf.push({ num: lNum++, text: line.slice(1) });
    } else if (line.startsWith('+')) {
      addBuf.push({ num: rNum++, text: line.slice(1) });
    } else {
      flushBuffers();
      const body = line.startsWith(' ') ? line.slice(1) : line;
      rows.push({
        leftNum: lNum++,
        leftText: body,
        leftType: 'ctx',
        rightNum: rNum++,
        rightText: body,
        rightType: 'ctx',
      });
    }
  }
  flushBuffers();
  return rows;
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
  const rows = useMemo(() => (mounted ? parseUnifiedDiff(code) : []), [code, mounted]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted) return null;

  return (
    <div className={`overlay${closing ? ' closing' : ''}`} onClick={onClose}>
      <div className={`dialog diff-dialog${closing ? ' closing' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <h3 className="dialog-title" style={{ fontSize: 22 }}>Side-by-Side Diff</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close diff viewer">
            <Icon name="close" />
          </button>
        </div>
        <div className="diff-table-wrap">
          <table className="diff-table">
            <tbody>
              {rows.map((r, i) =>
                r.leftType === 'hunk' ? (
                  <tr key={i} className="diff-hunk">
                    <td colSpan={4}>{r.leftText}</td>
                  </tr>
                ) : (
                  <tr key={i}>
                    <td className="diff-ln">{r.leftNum ?? ''}</td>
                    <td className={r.leftType === 'del' ? 'diff-del' : undefined} style={{ width: '48%' }}>
                      {r.leftText}
                    </td>
                    <td className="diff-ln">{r.rightNum ?? ''}</td>
                    <td className={r.rightType === 'add' ? 'diff-add' : undefined} style={{ width: '48%' }}>
                      {r.rightText}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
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
  const [resolvedLang, setResolvedLang] = useState(language || '');
  const [html, setHtml] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [mermaidSvg, setMermaidSvg] = useState<string | null>(null);
  const [mermaidErr, setMermaidErr] = useState(false);

  const lowerLang = (language || '').toLowerCase();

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
              <Icon name="question" size={18} />
            </div>
            <div>
              <div className="inline-card-title">{parsed.question}</div>
              <div className="inline-card-sub">
                {parsed.options.length} options · {parsed.multiSelect ? 'Choose any that apply' : 'Single choice'}
              </div>
            </div>
          </div>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent-text)', flexShrink: 0 }}>
            Answer →
          </span>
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
              <Icon name="bulletin" size={18} />
            </div>
            <div>
              <div className="inline-card-title">{parsed.title}</div>
              <div className="inline-card-sub">Open in Bulletins reader</div>
            </div>
          </div>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent-text)', flexShrink: 0 }}>
            Read →
          </span>
        </button>
      );
    }
  }

  useEffect(() => {
    let active = true;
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
          setResolvedLang(guessed);
        }
      } else {
        setResolvedLang(lang);
      }
      const rendered = await highlightCode(code, lang);
      if (active) setHtml(rendered);
    })();

    return () => {
      active = false;
    };
  }, [code, language, lowerLang]);

  if (lowerLang === 'mermaid' && mermaidSvg && !mermaidErr) {
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(mermaidSvg)}`;
    return (
      <div className="md-mermaid">
        <img
          src={dataUrl}
          alt="Mermaid diagram"
          className="md-inline-svg-img"
          onClick={() => callbacks.onOpenImage?.(dataUrl, 'Mermaid diagram')}
        />
      </div>
    );
  }

  const isDiff = lowerLang === 'diff' || lowerLang === 'patch';

  const onCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <>
      <div className="md-code-wrap">
        <div className="md-code-head">
          <span className="md-code-lang">{resolvedLang || 'text'}</span>
          <div className="md-code-actions">
            {isDiff && (
              <button type="button" className="md-code-btn" onClick={() => setDiffOpen(true)}>
                <Icon name="expand" size={12} />
                Side-by-side
              </button>
            )}
            <button type="button" className="md-code-btn" onClick={onCopy}>
              <Icon name={copied ? 'check' : 'copy'} size={12} />
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
        {html ? (
          <div className="md-code-pre" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <pre className="md-code-pre">
            <code>{code}</code>
          </pre>
        )}
      </div>
      {isDiff && <SideBySideDiffModal code={code} open={diffOpen} onClose={() => setDiffOpen(false)} />}
    </>
  );
}

// --- Smart Text Token Transformer (file paths, unambiguous #N PR links, 8-char session mentions) ---
function enrichTextNode(text: string, callbacks: MarkdownCallbacks): React.ReactNode {
  const re =
    /(\/[A-Za-z0-9._/-]+\.[A-Za-z0-9]+(?::\d+(?::\d+|-\d+)?|#L\d+(?:-L\d+)?)?|\bPR\s+#\d+\b|#\d+\b|\b[0-9a-f]{8}(?:-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?\b)/g;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = re.exec(text)) !== null) {
    const token = match[0];
    const start = match.index;
    if (start > lastIdx) parts.push(text.slice(lastIdx, start));

    if (token.startsWith('/')) {
      const loc = parseFileLocation(token);
      if (loc) {
        const shortName = loc.path.split('/').slice(-2).join('/');
        const suffix = loc.line ? `:${loc.line}${loc.endLine ? `-${loc.endLine}` : ''}` : '';
        parts.push(
          <button
            key={`${start}-${token}`}
            type="button"
            className="smart-link smart-link-file"
            title={token}
            onClick={() => callbacks.onOpenFile?.(loc)}
          >
            <Icon name="file" size={12} />
            <span>
              {shortName}
              {suffix}
            </span>
          </button>,
        );
      } else {
        parts.push(token);
      }
    } else if (token.startsWith('#') || /^PR\s+#/i.test(token)) {
      const prevChar = start > 0 ? text[start - 1] : '';
      const validBoundary = !token.startsWith('#') || !/[A-Za-z0-9_/#-]/.test(prevChar);
      const prNum = Number(token.replace(/^PR\s+/i, '').slice(1));
      const matchingPrs =
        validBoundary && Number.isFinite(prNum) && callbacks.prs?.length
          ? callbacks.prs.filter((p) => p.number === prNum)
          : [];

      if (matchingPrs.length === 1) {
        const pr = matchingPrs[0];
        parts.push(
          <a
            key={`${start}-${token}`}
            href={pr.url}
            target="_blank"
            rel="noreferrer"
            className="smart-link smart-link-pr"
            title={`${pr.owner}/${pr.repo} #${pr.number} — ${pr.title}`}
          >
            <Icon name="pr" size={12} />
            <span>PR #{pr.number}</span>
          </a>,
        );
      } else {
        parts.push(token);
      }
    } else {
      const sess = matchUniqueSession(token, callbacks.sessions);
      if (sess) {
        parts.push(
          <button
            key={`${start}-${token}`}
            type="button"
            className={`smart-link smart-link-session${sess.archived ? ' archived' : ''}`}
            onClick={() => callbacks.onOpenSession?.(sess.id)}
          >
            <Badge id={sess.id} isManager={sess.isManager} size={16} />
            <span>{sess.name}</span>
          </button>,
        );
      } else {
        parts.push(token);
      }
    }
    lastIdx = start + token.length;
  }

  if (lastIdx === 0) return text;
  if (lastIdx < text.length) parts.push(text.slice(lastIdx));
  return parts;
}

const SKIP_TRANSFORM_TAGS = new Set(['a', 'button', 'code', 'pre']);

function transformChildren(children: React.ReactNode, callbacks: MarkdownCallbacks): React.ReactNode {
  return React.Children.map(children, (child) => {
    if (typeof child === 'string') return enrichTextNode(child, callbacks);
    if (
      React.isValidElement<{ children?: React.ReactNode }>(child) &&
      typeof child.type === 'string' &&
      !SKIP_TRANSFORM_TAGS.has(child.type) &&
      child.props.children !== undefined
    ) {
      return React.cloneElement(child, undefined, transformChildren(child.props.children, callbacks));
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
  // Check standalone inline SVG block
  if (/^\s*<svg[\s>][\s\S]*<\/svg>\s*$/i.test(block)) {
    const safe = sanitizeSvg(block);
    if (safe) {
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safe)}`;
      return (
        <div className={`md-inline-svg-wrap${fade ? ' md-stream-tail' : ''}`}>
          <img
            src={dataUrl}
            alt="Inline graphic"
            className="md-inline-svg-img"
            onClick={() => callbacks.onOpenImage?.(dataUrl, 'Inline graphic')}
          />
        </div>
      );
    }
  }

  return (
    <div className={fade ? 'md-stream-tail' : undefined}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p({ children }) {
            return <p>{transformChildren(children, callbacks)}</p>;
          },
          li({ children }) {
            return <li>{transformChildren(children, callbacks)}</li>;
          },
          td({ children }) {
            return <td>{transformChildren(children, callbacks)}</td>;
          },
          th({ children }) {
            return <th>{transformChildren(children, callbacks)}</th>;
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
                  className="smart-link smart-link-pr"
                  title={`${pr.owner}/${pr.repo} #${pr.number}`}
                >
                  <Icon name="pr" size={12} />
                  <span>PR #{pr.number}</span>
                </a>
              );
            }
            const bdoc = parseBdocUrl(url);
            if (bdoc) {
              return (
                <a
                  href={url}
                  className="smart-link smart-link-bdoc"
                  title={`bdocs/${bdoc.slug}${bdoc.version ? ` (v${bdoc.version})` : ''}`}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                      e.preventDefault();
                      callbacks.onOpenBdoc?.(bdoc.slug, bdoc.version);
                    }
                  }}
                >
                  <Icon name="doc" size={12} />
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
                    className={`smart-link smart-link-session${sess.archived ? ' archived' : ''}`}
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
              if (loc) {
                const shortName = loc.path.split('/').slice(-2).join('/');
                return (
                  <button
                    type="button"
                    className="smart-link smart-link-file"
                    title={raw}
                    onClick={() => callbacks.onOpenFile?.(loc)}
                  >
                    <Icon name="file" size={12} />
                    <span>
                      {shortName}
                      {loc.line ? `:${loc.line}` : ''}
                    </span>
                  </button>
                );
              }
              const sess = matchUniqueSession(raw, callbacks.sessions);
              if (sess) {
                return (
                  <button
                    type="button"
                    className={`smart-link smart-link-session${sess.archived ? ' archived' : ''}`}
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
        {block}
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
