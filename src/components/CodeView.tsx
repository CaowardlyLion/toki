import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CodeRepo } from '../../shared/types.ts';
import { codeHash, type CodeRoute } from '../../shared/code.ts';
import { isDesktopShell } from '../codeRoute.ts';
import {
  applyVimMotion,
  createVimCursorState,
  findMatchesInLines,
  MAX_IN_FILE_MATCHES,
  segmentLine,
  type InFileMatch,
  type LineMatchRange,
  type VimCursorState,
} from '../codeView.ts';
import { highlightLines } from '../highlight.ts';
import { Icon } from './icons.tsx';
import './code.css';

const BLOCK_LINES = 200;
const LINE_HEIGHT = 20;

interface ColoredToken {
  text: string;
  start: number;
  end: number;
  color?: string;
  fontStyle?: string;
  fontWeight?: string;
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseHighlightedLine(html: string): ColoredToken[] {
  const out: ColoredToken[] = [];
  const re = /<span style="([^"]*)">([\s\S]*?)<\/span>|([^<]+)/g;
  let offset = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    if (m[3] !== undefined) {
      const text = decodeHtmlEntities(m[3]);
      if (text.length > 0) {
        out.push({ text, start: offset, end: offset + text.length });
        offset += text.length;
      }
    } else {
      const styleStr = m[1] ?? '';
      const text = decodeHtmlEntities(m[2] ?? '');
      if (text.length > 0) {
        let color: string | undefined;
        let fontStyle: string | undefined;
        let fontWeight: string | undefined;
        for (const decl of styleStr.split(';')) {
          const colon = decl.indexOf(':');
          if (colon === -1) continue;
          const prop = decl.slice(0, colon).trim().toLowerCase();
          const val = decl.slice(colon + 1).trim();
          if (prop === 'color') color = val;
          else if (prop === 'font-style') fontStyle = val;
          else if (prop === 'font-weight') fontWeight = val;
        }
        out.push({ text, start: offset, end: offset + text.length, color, fontStyle, fontWeight });
        offset += text.length;
      }
    }
  }
  return out;
}

function renderTokenSlice(tokens: ColoredToken[] | null, start: number, end: number, fallbackText: string): React.ReactNode {
  if (!tokens || tokens.length === 0) return fallbackText;
  const parts: React.ReactNode[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.end <= start) continue;
    if (tok.start >= end) break;
    const s = Math.max(start, tok.start) - tok.start;
    const e = Math.min(end, tok.end) - tok.start;
    const slice = tok.text.slice(s, e);
    if (!slice) continue;
    if (tok.color || tok.fontStyle || tok.fontWeight) {
      parts.push(
        <span
          key={i}
          style={{
            color: tok.color,
            fontStyle: tok.fontStyle,
            fontWeight: tok.fontWeight,
          }}
        >
          {slice}
        </span>,
      );
    } else {
      parts.push(slice);
    }
  }
  return parts.length > 0 ? parts : fallbackText;
}

const CodeLineBlock = memo(function CodeLineBlock({
  root,
  path,
  startLine,
  lines,
  highlighted,
  targetLine,
  cursorLine,
  cursorCol,
  vimEnabled,
  matchesByLine,
  onSelectLine,
  onClickLineAnchor,
}: {
  root: string;
  path: string;
  startLine: number;
  lines: string[];
  highlighted: string[] | null;
  targetLine: number | null;
  cursorLine: number;
  cursorCol: number;
  vimEnabled: boolean;
  matchesByLine: Map<number, LineMatchRange[]>;
  onSelectLine: (lineIdx: number) => void;
  onClickLineAnchor: (e: React.MouseEvent<HTMLAnchorElement>, lineNum: number) => void;
}) {
  return (
    <div className="code-block" data-block-start={startLine}>
      {lines.map((line, offset) => {
        const lineIdx = startLine + offset;
        const lineNum = lineIdx + 1;
        const isTarget = targetLine === lineIdx;
        const isCursorLine = vimEnabled && cursorLine === lineIdx;
        const lineMatches = matchesByLine.get(lineIdx);
        const hasMatches = Boolean(lineMatches && lineMatches.length > 0);
        const hl = highlighted ? highlighted[lineIdx] : undefined;

        let contentNode: React.ReactNode;
        if (!hasMatches && !isCursorLine) {
          if (hl !== undefined) {
            contentNode = (
              <span
                className="code-text"
                dangerouslySetInnerHTML={{ __html: hl || ' ' }}
              />
            );
          } else {
            contentNode = <span className="code-text">{line || ' '}</span>;
          }
        } else {
          const segments = segmentLine(
            line,
            lineMatches ?? [],
            isCursorLine ? cursorCol : undefined,
          );
          const parsedTokens = hl !== undefined ? parseHighlightedLine(hl) : null;
          contentNode = (
            <span className="code-text">
              {segments.length === 0
                ? ' '
                : segments.map((seg, idx) => {
                    const inner = renderTokenSlice(parsedTokens, seg.start, seg.end, seg.text);
                    const wrapped = seg.cursor ? (
                      <span className="code-vim-cursor">{inner}</span>
                    ) : (
                      inner
                    );
                    if (seg.match) {
                      return (
                        <mark
                          key={`${seg.start}-${idx}`}
                          className={`code-match${seg.activeMatch ? ' active' : ''}`}
                        >
                          {wrapped}
                        </mark>
                      );
                    }
                    return <React.Fragment key={`${seg.start}-${idx}`}>{wrapped}</React.Fragment>;
                  })}
            </span>
          );
        }

        return (
          <div
            key={lineIdx}
            data-code-line={lineIdx}
            className={`code-line${isTarget ? ' target-line' : ''}${isCursorLine ? ' cursor-line' : ''}`}
            onClick={() => onSelectLine(lineIdx)}
          >
            <a
              className="code-ln"
              href={codeHash(root, path, lineNum)}
              tabIndex={-1}
              onClick={(e) => onClickLineAnchor(e, lineNum)}
            >
              {lineNum}
            </a>
            {contentNode}
          </div>
        );
      })}
    </div>
  );
});

export interface CodeViewProps {
  repos: CodeRepo[];
  route: CodeRoute;
  initialSearch?: string;
  onNavigate: (repoId?: string, path?: string, line?: number) => void;
  onOpenSearch: (mode: 'files' | 'grep') => void;
  onExit: () => void;
}

export function CodeView({
  repos,
  route,
  initialSearch,
  onNavigate,
  onOpenSearch,
  onExit,
}: CodeViewProps) {
  const activeRoot = route.root ?? route.repoId;
  const activeRepo = repos.find((r) => r.id === activeRoot) ?? null;
  const activeFile = activeRepo?.files.find((f) => f.path === route.path) ?? null;
  const lines = useMemo(() => (activeFile ? activeFile.content.split('\n') : []), [activeFile]);

  const [vimEnabled, setVimEnabled] = useState(true);
  const [vim, setVim] = useState<VimCursorState>(() =>
    createVimCursorState(route.line ? route.line - 1 : 0, 0),
  );
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findRegex, setFindRegex] = useState(false);
  const [findCase, setFindCase] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [highlighted, setHighlighted] = useState<string[] | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [clientHeight, setClientHeight] = useState(640);
  const [treeOpen, setTreeOpen] = useState(true);
  const [copiedPath, setCopiedPath] = useState(false);

  const viewerRef = useRef<HTMLDivElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const desktopShell = isDesktopShell();

  // Seed in-file search when opening a match from CodeSearch
  useEffect(() => {
    const trimmed = initialSearch?.trim() ?? '';
    if (!trimmed) return;
    setFindQuery(trimmed);
    setFindOpen(true);
  }, [initialSearch, activeRoot, route.path]);

  // Sync target line on route change & scroll into view
  useEffect(() => {
    const targetLine = route.line
      ? Math.max(0, Math.min(Math.max(0, lines.length - 1), route.line - 1))
      : 0;
    setVim(createVimCursorState(targetLine, 0));

    const el = viewerRef.current;
    if (el && lines.length > 0) {
      const targetTop = targetLine * LINE_HEIGHT;
      const desiredScroll = Math.max(0, targetTop - Math.floor(el.clientHeight / 3));
      el.scrollTop = desiredScroll;
      setScrollTop(desiredScroll);
    }
  }, [activeRoot, route.path, route.line, lines.length]);

  // Track viewer viewport height for virtualization & half-page Vim jumps
  useEffect(() => {
    const el = viewerRef.current;
    if (!el) return;
    const measure = () => {
      setClientHeight(el.clientHeight || 640);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [activeFile?.path]);

  // Shiki syntax highlighting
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

  // In-file search matches (smart-case, literal & regex, capped at 5,000)
  const searchResult = useMemo(
    () =>
      findMatchesInLines(lines, findQuery, {
        regex: findRegex,
        caseSensitive: findCase,
        maxMatches: MAX_IN_FILE_MATCHES,
      }),
    [lines, findQuery, findRegex, findCase],
  );

  // Align active match index when query or target line changes
  useEffect(() => {
    if (searchResult.matches.length === 0) {
      setActiveMatchIdx(0);
      return;
    }
    const targetLine = route.line ? route.line - 1 : vim.line;
    const onOrAfter = searchResult.matches.findIndex((m) => m.line >= targetLine);
    setActiveMatchIdx(onOrAfter >= 0 ? onOrAfter : 0);
  }, [searchResult.matches, route.line]);

  const matchesByLine = useMemo(() => {
    const map = new Map<number, LineMatchRange[]>();
    const list = searchResult.matches;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      let arr = map.get(m.line);
      if (!arr) {
        arr = [];
        map.set(m.line, arr);
      }
      arr.push({ start: m.start, end: m.end, active: i === activeMatchIdx });
    }
    return map;
  }, [searchResult.matches, activeMatchIdx]);

  const scrollLineIntoView = useCallback((lineIdx: number, center = false) => {
    const el = viewerRef.current;
    if (!el) return;
    const lineTop = lineIdx * LINE_HEIGHT;
    const lineBottom = lineTop + LINE_HEIGHT;
    const viewTop = el.scrollTop;
    const viewBottom = viewTop + el.clientHeight;
    const pad = LINE_HEIGHT * 2;
    if (center) {
      const next = Math.max(0, lineTop - Math.floor(el.clientHeight / 2) + Math.floor(LINE_HEIGHT / 2));
      el.scrollTop = next;
      setScrollTop(next);
    } else if (lineTop < viewTop + pad) {
      const next = Math.max(0, lineTop - pad);
      el.scrollTop = next;
      setScrollTop(next);
    } else if (lineBottom > viewBottom - pad) {
      const next = Math.max(0, lineBottom - el.clientHeight + pad);
      el.scrollTop = next;
      setScrollTop(next);
    }
  }, []);

  const jumpToMatch = useCallback(
    (idx: number) => {
      const list = searchResult.matches;
      if (list.length === 0) return;
      const wrapped = ((idx % list.length) + list.length) % list.length;
      const hit: InFileMatch = list[wrapped];
      setActiveMatchIdx(wrapped);
      setVim((prev) => ({
        ...prev,
        line: hit.line,
        col: hit.start,
        desiredCol: hit.start,
        count: '',
        pendingG: false,
      }));
      scrollLineIntoView(hit.line, true);
    },
    [searchResult.matches, scrollLineIntoView],
  );

  const jumpRelativeMatch = useCallback(
    (dir: 1 | -1) => {
      if (searchResult.matches.length === 0) return;
      jumpToMatch(activeMatchIdx + dir);
    },
    [searchResult.matches.length, activeMatchIdx, jumpToMatch],
  );

  const openFindBar = useCallback(() => {
    setFindOpen(true);
    window.setTimeout(() => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    }, 10);
  }, []);

  const closeFindBar = useCallback(() => {
    setFindOpen(false);
    viewerRef.current?.focus();
  }, []);

  // Global CodeView shortcuts (respecting desktop-only Cmd+P!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'p' && !e.shiftKey && !e.altKey) {
          // Only bind Cmd/Ctrl+P to content search inside the desktop shell
          // so normal browser tabs preserve native Print.
          if (isDesktopShell()) {
            e.preventDefault();
            e.stopPropagation();
            onOpenSearch('grep');
          }
          return;
        }
        if (lower === 'f' && e.shiftKey && !e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          onOpenSearch('grep');
          return;
        }
        if (lower === 'f' && !e.shiftKey && !e.altKey && activeFile) {
          e.preventDefault();
          e.stopPropagation();
          openFindBar();
          return;
        }
        if (lower === 'g' && !e.altKey && findQuery && activeFile) {
          e.preventDefault();
          e.stopPropagation();
          jumpRelativeMatch(e.shiftKey ? -1 : 1);
          return;
        }
        if (e.key === '[' && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          window.history.back();
          return;
        }
        if (e.key === ']' && !e.shiftKey && !e.altKey) {
          e.preventDefault();
          window.history.forward();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeFile, findQuery, jumpRelativeMatch, onOpenSearch, openFindBar]);

  // 200-line block virtualization with 1-block overscan
  const totalBlocks = Math.ceil(lines.length / BLOCK_LINES);
  const blockHeight = BLOCK_LINES * LINE_HEIGHT;
  const firstVisibleBlock = totalBlocks > 0 ? Math.floor(scrollTop / blockHeight) : 0;
  const lastVisibleBlock =
    totalBlocks > 0 ? Math.floor((scrollTop + Math.max(clientHeight, 600)) / blockHeight) : -1;
  const startBlock = Math.max(0, firstVisibleBlock - 1);
  const endBlock = Math.min(totalBlocks - 1, lastVisibleBlock + 1);
  const topSpacerPx = startBlock * blockHeight;
  const renderedEndLine =
    totalBlocks > 0 ? Math.min(lines.length, (endBlock + 1) * BLOCK_LINES) : 0;
  const bottomSpacerPx = Math.max(0, lines.length - renderedEndLine) * LINE_HEIGHT;

  const visibleBlocks = useMemo(() => {
    if (totalBlocks === 0 || endBlock < startBlock) return [];
    const out: Array<{ blockIdx: number; startLine: number; slice: string[] }> = [];
    for (let b = startBlock; b <= endBlock; b++) {
      const startLine = b * BLOCK_LINES;
      out.push({
        blockIdx: b,
        startLine,
        slice: lines.slice(startLine, startLine + BLOCK_LINES),
      });
    }
    return out;
  }, [lines, totalBlocks, startBlock, endBlock]);

  const gutterWidth = `${Math.max(2, String(lines.length).length)}ch`;
  const targetLineIdx = route.line ? route.line - 1 : null;

  const handleSelectLine = useCallback((lineIdx: number) => {
    setVim((prev) => ({
      ...prev,
      line: lineIdx,
      col: Math.min(prev.col, Math.max(0, (lines[lineIdx]?.length ?? 1) - 1)),
      count: '',
      pendingG: false,
    }));
    viewerRef.current?.focus();
  }, [lines]);

  const handleClickLineAnchor = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, lineNum: number) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (activeRoot && activeFile) {
        onNavigate(activeRoot, activeFile.path, lineNum);
      }
      setVim(createVimCursorState(lineNum - 1, 0));
      viewerRef.current?.focus();
    },
    [activeRoot, activeFile, onNavigate],
  );

  const handleViewerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Handle Escape locally first: find bar -> pending Vim count/g -> exit Code
    if (e.key === 'Escape') {
      if (findOpen) {
        e.preventDefault();
        e.stopPropagation();
        closeFindBar();
        return;
      }
      if (vimEnabled && (vim.count.length > 0 || vim.pendingG)) {
        const res = applyVimMotion(lines, vim, {
          key: 'Escape',
          visibleLines: Math.max(1, Math.floor(clientHeight / LINE_HEIGHT)),
        });
        if (res.handled) {
          e.preventDefault();
          e.stopPropagation();
          setVim(res.state);
          return;
        }
      }
      e.preventDefault();
      onExit();
      return;
    }

    if (!vimEnabled || lines.length === 0) return;

    if (!e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === '/') {
        e.preventDefault();
        e.stopPropagation();
        setVim((prev) => ({ ...prev, count: '', pendingG: false }));
        openFindBar();
        return;
      }
      if (e.key === 'n' && findQuery) {
        e.preventDefault();
        e.stopPropagation();
        jumpRelativeMatch(1);
        return;
      }
      if (e.key === 'N' && findQuery) {
        e.preventDefault();
        e.stopPropagation();
        jumpRelativeMatch(-1);
        return;
      }
    }

    const visibleLines = Math.max(1, Math.floor(clientHeight / LINE_HEIGHT));
    const result = applyVimMotion(lines, vim, {
      key: e.key,
      ctrlKey: e.ctrlKey,
      metaKey: e.metaKey,
      altKey: e.altKey,
      visibleLines,
    });

    if (result.handled) {
      e.preventDefault();
      e.stopPropagation();
      setVim(result.state);
      if (result.moved) {
        scrollLineIntoView(result.state.line);
      }
    } else if (result.clearedPending) {
      setVim(result.state);
    }
  };

  const handleCopyPath = () => {
    if (!activeRepo || !activeFile) return;
    const text = `${activeRepo.name}/${activeFile.path}${route.line ? `:${route.line}` : ''}`;
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopiedPath(true);
        window.setTimeout(() => setCopiedPath(false), 1400);
      },
      () => {},
    );
  };

  const pendingIndicator = `${vim.count}${vim.pendingG ? 'g' : ''}`;

  return (
    <div className="code-view">
      <header className="code-head">
        <div className="code-head-left">
          <button type="button" className="ghost small" onClick={onExit}>
            Back to chat
          </button>
          <div className="code-title-wrap">
            <h1 className="code-title">{activeRepo ? activeRepo.name : 'Code'}</h1>
            {activeRepo?.branch && <span className="code-branch">{activeRepo.branch}</span>}
          </div>
        </div>
        <div className="code-head-right">
          <button type="button" className="ghost small" onClick={() => onOpenSearch('files')}>
            <Icon name="search" size={14} />
            <span>Files</span>
          </button>
          <button type="button" className="ghost small" onClick={() => onOpenSearch('grep')}>
            <Icon name="search" size={14} />
            <span>Search</span>
            <kbd>{desktopShell ? '⌘P' : '⌘⇧F'}</kbd>
          </button>
        </div>
      </header>

      <div className="code-subbar">
        <div className="code-subbar-left">
          <button
            type="button"
            className={`code-sub-btn${treeOpen ? ' active' : ''}`}
            onClick={() => setTreeOpen((v) => !v)}
            aria-pressed={treeOpen}
            title="Toggle repository file list"
          >
            <Icon name="list" size={14} />
            <span>Files</span>
          </button>
          {activeFile ? (
            <>
              <span className="code-crumb" title={`${activeRepo?.name}/${activeFile.path}`}>
                {activeFile.path}
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={handleCopyPath}
                title="Copy file path"
                aria-label="Copy file path"
              >
                <Icon name={copiedPath ? 'check' : 'copy'} size={14} />
              </button>
            </>
          ) : (
            <span className="code-crumb muted">Select a file to inspect</span>
          )}
        </div>

        <div className="code-subbar-right">
          {activeFile && (
            <>
              <span className="code-meta tabular">
                {activeFile.language} · {lines.length} lines
              </span>
              <span className="code-meta tabular">
                Ln {vim.line + 1}, Col {vim.col + 1}
                {pendingIndicator ? ` (${pendingIndicator})` : ''}
              </span>
              <button
                type="button"
                className={`code-sub-btn${findOpen ? ' active' : ''}`}
                onClick={() => (findOpen ? closeFindBar() : openFindBar())}
                aria-pressed={findOpen}
                title="Find in file (⌘F or /)"
              >
                <Icon name="search" size={14} />
                <span>Find</span>
              </button>
              <label className="code-vim-toggle">
                <input
                  type="checkbox"
                  checked={vimEnabled}
                  onChange={(e) => setVimEnabled(e.target.checked)}
                />
                <span>Vim</span>
              </label>
            </>
          )}
        </div>
      </div>

      {findOpen && activeFile && (
        <div
          className="code-find"
          role="search"
          aria-label="Find in file"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              closeFindBar();
            }
          }}
        >
          <Icon name="search" size={14} />
          <input
            ref={findInputRef}
            type="text"
            className="code-find-input"
            placeholder={findRegex ? 'Regex pattern in file…' : 'Find in file (smart-case)…'}
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closeFindBar();
              } else if (e.key === 'Enter') {
                e.preventDefault();
                jumpRelativeMatch(e.shiftKey ? -1 : 1);
              } else if (e.altKey && e.key.toLowerCase() === 'r') {
                e.preventDefault();
                setFindRegex((v) => !v);
              } else if (e.altKey && e.key.toLowerCase() === 'c') {
                e.preventDefault();
                setFindCase((v) => !v);
              }
            }}
          />
          <button
            type="button"
            className={`code-find-opt${findRegex ? ' active' : ''}`}
            aria-pressed={findRegex}
            title="Regular expression (Alt+R)"
            onClick={() => setFindRegex((v) => !v)}
          >
            .*
          </button>
          <button
            type="button"
            className={`code-find-opt${findCase ? ' active' : ''}`}
            aria-pressed={findCase}
            title="Match case (Alt+C; smart-case when off)"
            onClick={() => setFindCase((v) => !v)}
          >
            Aa
          </button>

          {searchResult.regexError ? (
            <span className="code-find-error" role="status" title={searchResult.regexError}>
              Invalid regex: {searchResult.regexError}
            </span>
          ) : (
            <span className="code-find-count tabular">
              {searchResult.matches.length > 0
                ? `${activeMatchIdx + 1} / ${searchResult.matches.length}${searchResult.truncated ? '+' : ''}`
                : findQuery
                  ? '0 / 0'
                  : ''}
            </span>
          )}

          <button
            type="button"
            className="code-find-nav"
            disabled={searchResult.matches.length === 0}
            title="Previous match (Shift+Enter)"
            aria-label="Previous match"
            onClick={() => jumpRelativeMatch(-1)}
          >
            ↑
          </button>
          <button
            type="button"
            className="code-find-nav"
            disabled={searchResult.matches.length === 0}
            title="Next match (Enter)"
            aria-label="Next match"
            onClick={() => jumpRelativeMatch(1)}
          >
            ↓
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={closeFindBar}
            aria-label="Close find bar"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      )}

      <div className="code-body">
        {treeOpen && (
          <nav className="code-tree" aria-label="Repositories and files">
            {repos.map((repo) => (
              <div key={repo.id} className="code-tree-group">
                <div className="section-label code-tree-repo">{repo.name}</div>
                {repo.files.map((f) => {
                  const isActive = activeRepo?.id === repo.id && activeFile?.path === f.path;
                  return (
                    <button
                      key={f.path}
                      type="button"
                      className={`code-file-btn${isActive ? ' active' : ''}`}
                      onClick={() => onNavigate(repo.id, f.path)}
                    >
                      <span className="code-file-name">{f.path}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        )}

        {activeFile && activeRoot ? (
          <div
            ref={viewerRef}
            className="code-viewer"
            style={{ ['--code-gutter' as string]: gutterWidth }}
            tabIndex={0}
            onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
            onKeyDown={handleViewerKeyDown}
          >
            <div className="code-viewer-lines">
              {topSpacerPx > 0 && (
                <div
                  className="code-spacer"
                  style={{ height: topSpacerPx }}
                  aria-hidden="true"
                />
              )}
              {visibleBlocks.map((block) => (
                <CodeLineBlock
                  key={block.blockIdx}
                  root={activeRoot}
                  path={activeFile.path}
                  startLine={block.startLine}
                  lines={block.slice}
                  highlighted={highlighted}
                  targetLine={targetLineIdx}
                  cursorLine={vim.line}
                  cursorCol={vim.col}
                  vimEnabled={vimEnabled}
                  matchesByLine={matchesByLine}
                  onSelectLine={handleSelectLine}
                  onClickLineAnchor={handleClickLineAnchor}
                />
              ))}
              {bottomSpacerPx > 0 && (
                <div
                  className="code-spacer"
                  style={{ height: bottomSpacerPx }}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        ) : (
          <div className="code-start">
            <h2 className="code-start-title">Code</h2>
            <p className="code-start-copy">
              Pick a file from the tree or search across repositories. Line numbers link directly to
              their hash anchor, and Vim motions navigate across lines and word boundaries.
            </p>
            <div className="code-legend">
              <span>
                <kbd>⌘⇧F</kbd> Content search
              </span>
              {desktopShell && (
                <span>
                  <kbd>⌘P</kbd> Quick content search
                </span>
              )}
              <span>
                <kbd>h/j/k/l</kbd> <kbd>w/b/e</kbd> <kbd>gg/G</kbd> Vim motions
              </span>
              <span>
                <kbd>Ctrl+d</kbd> / <kbd>Ctrl+u</kbd> Half-page jump
              </span>
              <span>
                <kbd>⌘F</kbd> or <kbd>/</kbd> Find in file
              </span>
              <span>
                <kbd>Esc</kbd> Clear count / exit Code
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
