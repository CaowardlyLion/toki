import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AgentView, BdocDocument, SkillEntry } from '../../shared/types.ts';
import { parseBdocUrl } from '../../shared/links.ts';
import { usePresence } from '../usePresence.ts';
import { Composer } from './Composer.tsx';
import { Icon } from './icons.tsx';
import { Markdown, type MarkdownCallbacks } from './Markdown.tsx';
import './bdocs.css';

const WIDTH_KEY = 'toki.bdocsWidth';
const MIN_WIDTH = 320;
const BDOC_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:";

const FALLBACK_MANAGER: AgentView = {
  id: 'manager',
  name: 'Manager',
  isManager: true,
  agent: 'pi',
  renderer: 'pi-native',
  model: 'anthropic/claude-opus-5-5',
  repo: '',
  repoName: '',
  state: 'idle',
  lifecycle: 'idle',
  supervised: true,
  done: false,
  archived: false,
  updatedAt: '',
};

function clampWidth(w: number): number {
  const maxW = Math.max(MIN_WIDTH, window.innerWidth - 296 - 420);
  return Math.max(MIN_WIDTH, Math.min(maxW, Math.round(w)));
}

function readPersistedWidth(): number | null {
  try {
    const raw = localStorage.getItem(WIDTH_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < MIN_WIDTH) return null;
    return clampWidth(parsed);
  } catch {
    return null;
  }
}

function writePersistedWidth(w: number | null): void {
  try {
    if (w === null) localStorage.removeItem(WIDTH_KEY);
    else localStorage.setItem(WIDTH_KEY, String(Math.max(MIN_WIDTH, Math.round(w))));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Inject ONLY the CSP meta tag into an HTML bdocs document — no scripts and no custom style overrides.
 */
export function buildBdocSrcDoc(rawHtml: string): string {
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${BDOC_CSP}">`;
  if (/<html[\s>]/i.test(rawHtml)) {
    if (/<head[\s>]/i.test(rawHtml)) {
      return rawHtml.replace(/<head([^>]*)>/i, `<head$1>${cspMeta}`);
    }
    return rawHtml.replace(/<html([^>]*)>/i, `<html$1><head>${cspMeta}</head>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8">${cspMeta}</head><body>${rawHtml}</body></html>`;
}

export function formatBdocsQuestionPrompt(
  doc: BdocDocument,
  question: string,
  quote?: string,
): string {
  const versionLabel = doc.version ?? 'latest';
  const header = `Question about the bdocs document "${doc.title}" (slug ${doc.slug}, version ${versionLabel}): ${doc.url}`;
  const parts = [header];
  const cleanQuote = quote?.trim();
  if (cleanQuote) {
    parts.push(
      cleanQuote
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n'),
    );
  }
  const cleanQuestion = question.trim();
  if (cleanQuestion) {
    parts.push(cleanQuestion);
  }
  return parts.join('\n\n');
}

export interface BdocsPanelProps {
  doc: BdocDocument | null;
  managerSession?: AgentView;
  skills?: SkillEntry[];
  onSendToManager?: (text: string, images?: Array<{ name: string; url: string }>) => void;
  onInterruptManager?: () => void;
  onOpenBdoc?: (slug: string, version?: number) => void;
  onAskAboutQuote?: (quote: string, docTitle: string) => void;
  onClose: () => void;
  callbacks: MarkdownCallbacks;
}

export function BdocsPanel({
  doc,
  managerSession,
  skills = [],
  onSendToManager,
  onInterruptManager,
  onOpenBdoc,
  onAskAboutQuote,
  onClose,
  callbacks,
}: BdocsPanelProps) {
  const { mounted, closing } = usePresence(Boolean(doc));
  const [width, setWidth] = useState<number | null>(readPersistedWidth);
  const [isResizing, setIsResizing] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState('');
  const [viewMode, setViewMode] = useState<'html' | 'markdown'>('html');

  const bodyRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const frameCleanupRef = useRef<(() => void) | null>(null);
  const draggingRef = useRef(false);

  const openBdocHandler = onOpenBdoc ?? callbacks.onOpenBdoc;
  const openBdocRef = useRef(openBdocHandler);
  openBdocRef.current = openBdocHandler;

  const docUrlRef = useRef(doc?.url ?? '');
  docUrlRef.current = doc?.url ?? '';

  const hasHtml = Boolean(doc?.html && doc.html.trim().length > 0);
  const renderHtml = hasHtml && viewMode === 'html';

  const safeSrcDoc = useMemo(
    () => (doc?.html ? buildBdocSrcDoc(doc.html) : ''),
    [doc?.html],
  );

  useEffect(() => {
    setSelectedQuote('');
    setViewMode(doc?.html ? 'html' : 'markdown');
  }, [doc?.slug, doc?.version, doc?.html]);

  // Capture text selection in the Markdown view
  const captureMarkdownSelection = useCallback(() => {
    const container = bodyRef.current;
    if (!container) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return;
    if (!sel.anchorNode || !container.contains(sel.anchorNode)) return;
    const text = sel.toString().trim();
    if (text.length > 0) {
      setSelectedQuote(text.slice(0, 1200));
    }
  }, []);

  // Attach selection capture & link interception to the HTML iframe document
  const attachFrameListeners = useCallback(() => {
    frameCleanupRef.current?.();
    frameCleanupRef.current = null;

    const frameDoc = frameRef.current?.contentDocument;
    if (!frameDoc) return;

    const readFrameSelection = () => {
      const sel = frameDoc.getSelection();
      if (!sel || sel.isCollapsed) return;
      if (!sel.anchorNode || !frameDoc.contains(sel.anchorNode)) return;
      const text = sel.toString().trim();
      if (text.length > 0) {
        setSelectedQuote(text.slice(0, 1200));
      }
    };

    const onFrameClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      const anchor = target?.closest?.('a[href]');
      if (!anchor) return;
      const rawHref = anchor.getAttribute('href')?.trim() ?? '';
      if (!rawHref || rawHref.startsWith('#')) return;

      e.preventDefault();
      let resolved = rawHref;
      try {
        resolved = new URL(rawHref, docUrlRef.current || 'https://bdocs.cbhq.net').toString();
      } catch {
        // use raw href
      }

      const bdocMatch = parseBdocUrl(resolved);
      if (bdocMatch && openBdocRef.current) {
        openBdocRef.current(bdocMatch.slug, bdocMatch.version);
        return;
      }

      if (/^https?:\/\//i.test(resolved)) {
        window.open(resolved, '_blank', 'noopener,noreferrer');
      }
    };

    frameDoc.addEventListener('mouseup', readFrameSelection);
    frameDoc.addEventListener('keyup', readFrameSelection);
    frameDoc.addEventListener('selectionchange', readFrameSelection);
    frameDoc.addEventListener('click', onFrameClick);

    frameCleanupRef.current = () => {
      frameDoc.removeEventListener('mouseup', readFrameSelection);
      frameDoc.removeEventListener('keyup', readFrameSelection);
      frameDoc.removeEventListener('selectionchange', readFrameSelection);
      frameDoc.removeEventListener('click', onFrameClick);
    };
  }, []);

  useEffect(() => {
    return () => {
      frameCleanupRef.current?.();
      frameCleanupRef.current = null;
    };
  }, [renderHtml, safeSrcDoc]);

  // Panel drag resizing with localStorage persistence & body selection lock
  const updateWidth = useCallback((next: number | null) => {
    setWidth(next);
    writePersistedWidth(next);
  }, []);

  const onPointerMove = useCallback(
    (e: MouseEvent) => {
      if (!draggingRef.current) return;
      updateWidth(clampWidth(window.innerWidth - e.clientX));
    },
    [updateWidth],
  );

  const onPointerUp = useCallback(() => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsResizing(false);
    document.body.classList.remove('bdocs-resizing');
  }, []);

  useEffect(() => {
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerUp);
    return () => {
      window.removeEventListener('mousemove', onPointerMove);
      window.removeEventListener('mouseup', onPointerUp);
      document.body.classList.remove('bdocs-resizing');
    };
  }, [onPointerMove, onPointerUp]);

  if (!mounted || !doc) return null;

  const handleSendQuestion = (
    questionText: string,
    images?: Array<{ name: string; url: string }>,
  ) => {
    const formatted = formatBdocsQuestionPrompt(doc, questionText, selectedQuote || undefined);
    if (onSendToManager) {
      onSendToManager(formatted, images);
    } else if (onAskAboutQuote) {
      onAskAboutQuote(selectedQuote || questionText, doc.title);
    }
    setSelectedQuote('');
  };

  return (
    <aside
      className={`bdocs-panel${closing ? ' closing' : ''}${isResizing ? ' resizing' : ''}`}
      style={width ? { width } : undefined}
      aria-label="Bdocs document panel"
    >
      <div
        className="bdocs-resize-handle"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize bdocs panel"
        tabIndex={0}
        title="Drag to resize · Double-click to reset · Arrow keys 16px"
        onMouseDown={(e) => {
          e.preventDefault();
          draggingRef.current = true;
          setIsResizing(true);
          document.body.classList.add('bdocs-resizing');
        }}
        onDoubleClick={() => updateWidth(null)}
        onKeyDown={(e) => {
          const cur = width ?? Math.min(720, Math.max(480, window.innerWidth * 0.36));
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            updateWidth(clampWidth(cur + 16));
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            updateWidth(clampWidth(cur - 16));
          }
        }}
      />

      <div className="bdocs-head">
        <div className="bdocs-head-left">
          <span className="bdocs-head-title" title={doc.title}>
            {doc.title}
          </span>
        </div>
        <div className="bdocs-head-actions">
          {hasHtml && (
            <button
              type="button"
              className="ghost small"
              onClick={() => setViewMode((m) => (m === 'html' ? 'markdown' : 'html'))}
            >
              {viewMode === 'html' ? 'Markdown' : 'HTML'}
            </button>
          )}
          {doc.url && (
            <a
              className="link-btn small"
              href={doc.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open in bdocs
            </a>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close bdocs panel"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      </div>

      <div className="bdocs-meta-strip">
        <span>{doc.author}</span>
        <span className="bdocs-version tabular">
          {doc.slug} · v{doc.version ?? 'latest'}
        </span>
      </div>

      {renderHtml ? (
        <iframe
          ref={frameRef}
          className="bdocs-frame"
          sandbox="allow-same-origin"
          srcDoc={safeSrcDoc}
          title={doc.title}
          onLoad={attachFrameListeners}
        />
      ) : (
        <div
          ref={bodyRef}
          className="bdocs-body"
          onMouseUp={captureMarkdownSelection}
          onKeyUp={captureMarkdownSelection}
        >
          <Markdown text={doc.markdown} callbacks={callbacks} />
        </div>
      )}

      <div className="bdocs-ask">
        {selectedQuote && (
          <div className="bdocs-quote-chip">
            <div className="bdocs-quote-text" title={selectedQuote}>
              “{selectedQuote}”
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSelectedQuote('')}
              aria-label="Clear quoted excerpt"
              title="Clear quote"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        )}
        <Composer
          session={managerSession ?? FALLBACK_MANAGER}
          skills={skills}
          compact
          placeholder={
            selectedQuote
              ? 'Ask manager about the selected excerpt…'
              : 'Ask manager about this document…'
          }
          onSend={handleSendQuestion}
          onInterrupt={() => onInterruptManager?.()}
        />
      </div>
    </aside>
  );
}
