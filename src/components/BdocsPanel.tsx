import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BdocDocument } from '../../shared/types.ts';
import { usePresence } from '../usePresence.ts';
import { Icon } from './Icons.tsx';
import { Markdown, type MarkdownCallbacks } from './Markdown.tsx';
import './bdocs.css';

type BdocWithHtml = BdocDocument & { html?: string };

const BDOC_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:;";

function clampWidth(w: number): number {
  const maxW = Math.max(320, window.innerWidth - 296 - 616);
  return Math.max(320, Math.min(maxW, w));
}

function buildSafeBdocSrcDoc(rawHtml: string): string {
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${BDOC_CSP}">`;
  const baseStyle = `<style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fbf9f5;
      color: #1b1a17;
      font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif;
      font-size: 14.5px;
      line-height: 1.62;
    }
    body { padding: 20px 24px 36px; }
    h1, h2, h3 {
      font-family: Didot, 'Bodoni 72', Georgia, serif;
      font-weight: 400;
      line-height: 1.2;
      color: #1b1a17;
      margin: 1.1em 0 0.45em;
    }
    h1:first-child, h2:first-child { margin-top: 0; }
    p { margin: 0 0 0.9em; color: #3e3a33; }
    code, pre { font-family: ui-monospace, 'SF Mono', Menlo, monospace; background: #f2eee6; }
    code { padding: 1px 5px; border-radius: 4px; font-size: 0.88em; }
    pre { padding: 10px 12px; border-radius: 8px; border: 1px solid #e2dccf; overflow-x: auto; }
    pre code { padding: 0; background: transparent; }
    blockquote { margin: 12px 0; padding-left: 12px; border-left: 2px solid #c8bfae; color: #625b50; }
    a { color: #343b86; text-decoration: none; }
    hr { border: none; border-top: 1px solid #e2dccf; margin: 18px 0; }
    img { max-width: 100%; height: auto; }
  </style>`;

  if (/<html[\s>]/i.test(rawHtml)) {
    if (/<head[\s>]/i.test(rawHtml)) {
      return rawHtml.replace(/<head([^>]*)>/i, `<head$1>${cspMeta}${baseStyle}`);
    }
    return rawHtml.replace(/<html([^>]*)>/i, `<html$1><head>${cspMeta}${baseStyle}</head>`);
  }

  return `<!doctype html><html><head><meta charset="utf-8">${cspMeta}${baseStyle}</head><body>${rawHtml}</body></html>`;
}

export function BdocsPanel({
  doc,
  onAskAboutQuote,
  onClose,
  callbacks,
}: {
  doc: BdocWithHtml | null;
  onAskAboutQuote: (quote: string, docTitle: string) => void;
  onClose: () => void;
  callbacks: MarkdownCallbacks;
}) {
  const { mounted, closing } = usePresence(Boolean(doc));
  const [width, setWidth] = useState<number | null>(null);
  const [selectedQuote, setSelectedQuote] = useState('');
  const [viewMode, setViewMode] = useState<'html' | 'markdown'>('html');
  const [manualQuoteOpen, setManualQuoteOpen] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const hasHtml = Boolean(doc?.html && doc.html.trim().length > 0);
  const renderHtml = hasHtml && viewMode === 'html';

  const safeSrcDoc = useMemo(
    () => (doc?.html ? buildSafeBdocSrcDoc(doc.html) : ''),
    [doc?.html],
  );

  useEffect(() => {
    setSelectedQuote('');
    setManualQuoteOpen(false);
    setViewMode(doc?.html ? 'html' : 'markdown');
  }, [doc?.slug, doc?.html]);

  const onPointerMove = useCallback((e: MouseEvent) => {
    if (!draggingRef.current) return;
    setWidth(clampWidth(window.innerWidth - e.clientX));
  }, []);

  const onPointerUp = useCallback(() => {
    draggingRef.current = false;
  }, []);

  useEffect(() => {
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerUp);
    return () => {
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('mouseup', onPointerUp);
    };
  }, [onPointerMove, onPointerUp]);

  if (!mounted || !doc) return null;

  return (
    <aside
      className={`side-doc-panel${closing ? ' closing' : ''}`}
      style={width ? { width } : undefined}
      aria-label="Bdocs document panel"
    >
      <div
        className="bdocs-resize-handle"
        role="separator"
        aria-orientation="vertical"
        tabIndex={0}
        title="Drag to resize · Double-click to reset · Arrow keys 16px"
        onMouseDown={(e) => {
          e.preventDefault();
          draggingRef.current = true;
        }}
        onDoubleClick={() => setWidth(null)}
        onKeyDown={(e) => {
          const cur = width ?? Math.min(720, Math.max(480, window.innerWidth * 0.36));
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setWidth(clampWidth(cur + 16));
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            setWidth(clampWidth(cur - 16));
          }
        }}
      />

      <div className="panel-head">
        <div className="panel-head-left">
          <Icon name="doc" size={15} />
          <span className="panel-head-title">{doc.title}</span>
        </div>
        <div className="panel-head-actions">
          {hasHtml && (
            <button
              type="button"
              className="ghost small"
              style={{ minHeight: 24, padding: '2px 8px', fontSize: 11 }}
              onClick={() => setViewMode((m) => (m === 'html' ? 'markdown' : 'html'))}
            >
              {viewMode === 'html' ? 'Text view' : 'HTML view'}
            </button>
          )}
          <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--muted)' }}>
            v/{doc.version}
          </span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close bdocs panel">
            <Icon name="close" size={15} />
          </button>
        </div>
      </div>

      <div className="panel-meta-strip">
        <span>{doc.author}</span>
        {renderHtml ? (
          <button
            type="button"
            className="subbar-action"
            style={{ height: 22, padding: '0 6px', fontSize: 11.5 }}
            onClick={() => setManualQuoteOpen((v) => !v)}
          >
            Quote excerpt
          </button>
        ) : (
          <span>Select text to quote in manager chat</span>
        )}
      </div>

      {renderHtml ? (
        <iframe
          className="bdocs-iframe"
          sandbox=""
          srcDoc={safeSrcDoc}
          title={doc.title}
          style={{
            flex: 1,
            width: '100%',
            minHeight: 0,
            border: 'none',
            background: 'var(--paper)',
          }}
        />
      ) : (
        <div
          ref={bodyRef}
          className="bdocs-body"
          onMouseUp={() => {
            const sel = window.getSelection()?.toString().trim() ?? '';
            if (sel.length >= 6) setSelectedQuote(sel.slice(0, 400));
          }}
        >
          <Markdown text={doc.markdown} callbacks={callbacks} />
        </div>
      )}

      {(selectedQuote || (renderHtml && manualQuoteOpen)) && (
        <div className="bdocs-quote-bar">
          {renderHtml && manualQuoteOpen && !selectedQuote ? (
            <textarea
              className="field-textarea"
              rows={2}
              autoFocus
              placeholder="Paste copied excerpt from document to quote in manager chat…"
              value={selectedQuote}
              onChange={(e) => setSelectedQuote(e.target.value.slice(0, 400))}
            />
          ) : (
            <div className="inline-comment-quote">“{selectedQuote}”</div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="ghost small"
              onClick={() => {
                setSelectedQuote('');
                setManualQuoteOpen(false);
              }}
            >
              Clear
            </button>
            <button
              type="button"
              className="primary small"
              disabled={!selectedQuote.trim()}
              onClick={() => {
                onAskAboutQuote(selectedQuote.trim(), doc.title);
                setSelectedQuote('');
                setManualQuoteOpen(false);
              }}
            >
              Ask manager about quote
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
