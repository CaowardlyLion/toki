import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { CodeRepo } from '../../shared/types.ts';
import type { CodeRoute } from '../../shared/code.ts';
import { highlightLines } from '../highlight.ts';
import { Icon } from './Icons.tsx';
import './code.css';

const CHUNK_SIZE = 200;

const CodeLineChunk = memo(function CodeLineChunk({
  startLine,
  lines,
  highlighted,
  cursorLine,
  matchSet,
  onSelectLine,
}: {
  startLine: number;
  lines: string[];
  highlighted: string[] | null;
  cursorLine: number;
  matchSet: Set<number>;
  onSelectLine: (lineIdx: number) => void;
}) {
  return (
    <div className="code-chunk" data-chunk-start={startLine}>
      {lines.map((line, offset) => {
        const lineIdx = startLine + offset;
        const isCursor = lineIdx === cursorLine;
        const isMatch = matchSet.has(lineIdx);
        const hl = highlighted ? highlighted[lineIdx] : undefined;
        return (
          <div
            key={lineIdx}
            data-code-line={lineIdx}
            className={`code-line${isCursor ? ' cursor-line' : ''}${isMatch ? ' match-line' : ''}`}
            onClick={() => onSelectLine(lineIdx)}
          >
            <span className="code-ln">{lineIdx + 1}</span>
            {hl !== undefined ? (
              <span
                className="code-text"
                dangerouslySetInnerHTML={{ __html: hl || ' ' }}
              />
            ) : (
              <span className="code-text">{line || ' '}</span>
            )}
          </div>
        );
      })}
    </div>
  );
});

export function CodeView({
  repos,
  route,
  onNavigate,
  onOpenSearch,
  onExit,
}: {
  repos: CodeRepo[];
  route: CodeRoute;
  onNavigate: (repoId?: string, path?: string, line?: number) => void;
  onOpenSearch: (mode: 'files' | 'grep') => void;
  onExit: () => void;
}) {
  const [vimEnabled, setVimEnabled] = useState(true);
  const [cursorLine, setCursorLine] = useState(route.line ? route.line - 1 : 0);
  const [cursorCol, setCursorCol] = useState(0);
  const [countBuf, setCountBuf] = useState('');
  const [pendingG, setPendingG] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [highlighted, setHighlighted] = useState<string[] | null>(null);
  const [loadedChunks, setLoadedChunks] = useState(1);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const activeRepo = repos.find((r) => r.id === route.repoId) ?? null;
  const activeFile = activeRepo?.files.find((f) => f.path === route.path) ?? null;
  const lines = useMemo(() => (activeFile ? activeFile.content.split('\n') : []), [activeFile]);

  const totalChunks = Math.max(1, Math.ceil(lines.length / CHUNK_SIZE));
  const visibleLineCount = Math.min(lines.length, loadedChunks * CHUNK_SIZE);
  const remainingLines = Math.max(0, lines.length - visibleLineCount);

  const chunks = useMemo(() => {
    const out: Array<{ startLine: number; slice: string[] }> = [];
    const count = Math.min(totalChunks, loadedChunks);
    for (let c = 0; c < count; c++) {
      const startLine = c * CHUNK_SIZE;
      out.push({ startLine, slice: lines.slice(startLine, startLine + CHUNK_SIZE) });
    }
    return out;
  }, [lines, totalChunks, loadedChunks]);

  useEffect(() => {
    const targetLine = route.line
      ? Math.max(0, Math.min(Math.max(0, lines.length - 1), route.line - 1))
      : 0;
    setCursorLine(targetLine);
    setCursorCol(0);
    setLoadedChunks(Math.max(1, Math.ceil((targetLine + 1) / CHUNK_SIZE)));
  }, [route.repoId, route.path, route.line, lines.length]);

  // Expand loaded chunks automatically whenever cursor moves past rendered range
  useEffect(() => {
    const needed = Math.max(1, Math.ceil((cursorLine + 1) / CHUNK_SIZE));
    setLoadedChunks((prev) => (needed > prev ? needed : prev));
  }, [cursorLine]);

  // Progressive 200-line chunk loading on scroll via IntersectionObserver
  useEffect(() => {
    if (remainingLines <= 0) return;
    const root = viewerRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setLoadedChunks((prev) => Math.min(totalChunks, prev + 1));
        }
      },
      { root, rootMargin: '240px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [remainingLines, totalChunks, activeFile?.path]);

  useEffect(() => {
    let alive = true;
    setHighlighted(null);
    if (!activeFile) return;
    highlightLines(activeFile.content, activeFile.language).then((res) => {
      if (alive) setHighlighted(res);
    });
    return () => {
      alive = false;
    };
  }, [activeFile]);

  const matchLines = useMemo(() => {
    if (!findQuery.trim()) return [];
    const q = findQuery.toLowerCase();
    const out: number[] = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes(q)) out.push(i);
    }
    return out;
  }, [lines, findQuery]);

  const matchSet = useMemo(() => new Set(matchLines), [matchLines]);

  const jumpNextMatch = (dir: 1 | -1) => {
    if (matchLines.length === 0) return;
    if (dir === 1) {
      const next = matchLines.find((l) => l > cursorLine) ?? matchLines[0];
      setCursorLine(next);
    } else {
      const prev = [...matchLines].reverse().find((l) => l < cursorLine) ?? matchLines[matchLines.length - 1];
      setCursorLine(prev);
    }
  };

  useEffect(() => {
    const row = viewerRef.current?.querySelector(`[data-code-line="${cursorLine}"]`);
    row?.scrollIntoView({ block: 'nearest' });
  }, [cursorLine, loadedChunks]);

  const handleSelectLine = (lineIdx: number) => {
    setCursorLine(lineIdx);
    viewerRef.current?.focus();
  };

  const handleViewerKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey) {
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
        window.setTimeout(() => findInputRef.current?.focus(), 10);
        return;
      }
      if (e.key.toLowerCase() === 'g' && findQuery) {
        e.preventDefault();
        jumpNextMatch(e.shiftKey ? -1 : 1);
        return;
      }
      if (e.key === '[') {
        e.preventDefault();
        window.history.back();
        return;
      }
      if (e.key === ']') {
        e.preventDefault();
        window.history.forward();
        return;
      }
      if (vimEnabled && e.ctrlKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setCursorLine((l) => Math.min(lines.length - 1, l + 15));
        return;
      }
      if (vimEnabled && e.ctrlKey && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        setCursorLine((l) => Math.max(0, l - 15));
        return;
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      if (findOpen) {
        setFindOpen(false);
        setFindQuery('');
      } else {
        onExit();
      }
      return;
    }

    if (!vimEnabled || lines.length === 0) return;

    if (/^[1-9]$/.test(e.key) || (e.key === '0' && countBuf.length > 0)) {
      e.preventDefault();
      setCountBuf((c) => (c + e.key).slice(0, 4));
      return;
    }

    const count = Math.max(1, Number(countBuf || '1'));
    const curLineText = lines[cursorLine] ?? '';

    if (e.key === 'g') {
      e.preventDefault();
      if (pendingG) {
        setCursorLine(0);
        setPendingG(false);
        setCountBuf('');
      } else {
        setPendingG(true);
      }
      return;
    }
    setPendingG(false);

    switch (e.key) {
      case 'j':
        e.preventDefault();
        setCursorLine((l) => Math.min(lines.length - 1, l + count));
        setCountBuf('');
        break;
      case 'k':
        e.preventDefault();
        setCursorLine((l) => Math.max(0, l - count));
        setCountBuf('');
        break;
      case 'h':
        e.preventDefault();
        setCursorCol((c) => Math.max(0, c - count));
        setCountBuf('');
        break;
      case 'l':
        e.preventDefault();
        setCursorCol((c) => Math.min(Math.max(0, curLineText.length - 1), c + count));
        setCountBuf('');
        break;
      case '0':
        e.preventDefault();
        setCursorCol(0);
        setCountBuf('');
        break;
      case '$':
        e.preventDefault();
        setCursorCol(Math.max(0, curLineText.length - 1));
        setCountBuf('');
        break;
      case 'w': {
        e.preventDefault();
        const m = /\W*\w+/.exec(curLineText.slice(cursorCol + 1));
        if (m) setCursorCol(Math.min(curLineText.length - 1, cursorCol + 1 + m.index));
        setCountBuf('');
        break;
      }
      case 'b': {
        e.preventDefault();
        const left = curLineText.slice(0, cursorCol);
        const m = /(\w+)\W*$/.exec(left);
        setCursorCol(m ? m.index : 0);
        setCountBuf('');
        break;
      }
      case 'e': {
        e.preventDefault();
        const m = /\w+/.exec(curLineText.slice(cursorCol + 1));
        if (m) setCursorCol(cursorCol + m.index + m[0].length);
        setCountBuf('');
        break;
      }
      case 'G':
        e.preventDefault();
        setCursorLine(countBuf ? Math.min(lines.length - 1, Math.max(0, count - 1)) : lines.length - 1);
        setCountBuf('');
        break;
      case '/':
        e.preventDefault();
        setFindOpen(true);
        window.setTimeout(() => findInputRef.current?.focus(), 10);
        setCountBuf('');
        break;
      case 'n':
        e.preventDefault();
        jumpNextMatch(1);
        break;
      case 'N':
        e.preventDefault();
        jumpNextMatch(-1);
        break;
    }
  };

  return (
    <div className="code-view">
      <div className="code-head">
        <div className="code-head-left">
          <button type="button" className="ghost small" onClick={onExit}>
            ← Back to chat
          </button>
          <span className="code-crumb">
            {activeRepo ? activeRepo.name : 'Code'}
            {activeFile ? ` / ${activeFile.path}` : ''}
          </span>
        </div>
        <div className="code-head-right">
          <button type="button" className="ghost small" onClick={() => onOpenSearch('files')}>
            <Icon name="search" size={13} />
            Find file <kbd>⌘P</kbd>
          </button>
          <button type="button" className="ghost small" onClick={() => onOpenSearch('grep')}>
            Grep <kbd>⌘⇧F</kbd>
          </button>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--muted)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={vimEnabled}
              onChange={(e) => setVimEnabled(e.target.checked)}
              style={{ accentColor: 'var(--accent)' }}
            />
            Vim
          </label>
        </div>
      </div>

      {findOpen && (
        <div className="thread-find">
          <Icon name="search" size={14} />
          <input
            ref={findInputRef}
            type="text"
            className="thread-find-input"
            placeholder="Find in file…"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setFindOpen(false);
                viewerRef.current?.focus();
              } else if (e.key === 'Enter') {
                e.preventDefault();
                jumpNextMatch(e.shiftKey ? -1 : 1);
              }
            }}
          />
          <span className="thread-find-count">{matchLines.length} matches</span>
          <button type="button" className="icon-btn" onClick={() => setFindOpen(false)}>
            <Icon name="close" size={14} />
          </button>
        </div>
      )}

      <div className="code-body">
        <nav className="code-tree" aria-label="Repositories and files">
          {repos.map((repo) => (
            <div key={repo.id} style={{ marginBottom: 10 }}>
              <div className="section-label" style={{ padding: '4px 8px' }}>
                {repo.name}
              </div>
              {repo.files.map((f) => {
                const isActive = activeRepo?.id === repo.id && activeFile?.path === f.path;
                return (
                  <button
                    key={f.path}
                    type="button"
                    className={`code-file-btn${isActive ? ' active' : ''}`}
                    onClick={() => onNavigate(repo.id, f.path)}
                  >
                    <Icon name="file" size={13} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {f.path}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {activeFile ? (
          <div
            ref={viewerRef}
            className="code-viewer"
            tabIndex={0}
            onKeyDown={handleViewerKeyDown}
          >
            <div className="code-viewer-lines">
              {chunks.map((chunk) => (
                <CodeLineChunk
                  key={chunk.startLine}
                  startLine={chunk.startLine}
                  lines={chunk.slice}
                  highlighted={highlighted}
                  cursorLine={cursorLine}
                  matchSet={matchSet}
                  onSelectLine={handleSelectLine}
                />
              ))}

              {remainingLines > 0 && (
                <div
                  ref={sentinelRef}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '12px 20px 12px 72px',
                  }}
                >
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => setLoadedChunks((prev) => Math.min(totalChunks, prev + 1))}
                  >
                    Load next {Math.min(CHUNK_SIZE, remainingLines)} lines ({remainingLines} remaining)
                  </button>
                  {remainingLines > CHUNK_SIZE && (
                    <button
                      type="button"
                      className="ghost small"
                      onClick={() => setLoadedChunks(totalChunks)}
                    >
                      Load all
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="code-start">
            <h2 className="code-start-title">Code Explorer</h2>
            <p style={{ maxWidth: 440, margin: 0 }}>
              Pick a file from the left tree or jump directly via keyboard shortcuts. Read-only Shiki highlighting with Vim motions enabled by default.
            </p>
            <div className="code-legend">
              <span><kbd>⌘P</kbd> Find file</span>
              <span><kbd>⌘⇧F</kbd> Content grep</span>
              <span><kbd>j</kbd>/<kbd>k</kbd>/<kbd>gg</kbd>/<kbd>G</kbd> Vim motions</span>
              <span><kbd>/</kbd> In-file search</span>
              <span><kbd>⌘[</kbd> / <kbd>⌘]</kbd> History</span>
              <span><kbd>Esc</kbd> Exit Code view</span>
            </div>
          </div>
        )}
      </div>

      <div className="code-status-bar">
        <span>
          {activeFile
            ? `${activeRepo?.name}/${activeFile.path} · ${activeFile.language} · ${
                remainingLines > 0
                  ? `${visibleLineCount}/${lines.length} lines`
                  : `${lines.length} lines`
              }`
            : `${repos.length} local repositories indexed (disconnected preview)`}
        </span>
        <span>
          {activeFile
            ? `${vimEnabled ? 'VIM' : 'NORMAL'} · Ln ${cursorLine + 1}, Col ${cursorCol + 1}${countBuf ? ` [${countBuf}]` : ''}`
            : 'Read-only'}
        </span>
      </div>
    </div>
  );
}
