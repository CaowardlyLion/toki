import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CodeRepo } from '../../shared/types.ts';
import type { CodeSearchQueryMode } from '../../shared/code.ts';
import { fuzzyMatchPath } from '../codeView.ts';
import { usePresence } from '../usePresence.ts';
import { Icon } from './icons.tsx';
import './code.css';

export type CodeSearchMode = 'files' | 'grep' | 'sourcegraph';

interface SearchHit {
  repoId: string;
  repoName: string;
  path: string;
  line?: number;
  snippet?: string;
  score: number;
  pathIndices?: number[];
}

function renderHighlightedText(text: string, indices?: number[]): React.ReactNode {
  if (!indices || indices.length === 0) return text;
  const idxSet = new Set(indices);
  const parts: React.ReactNode[] = [];
  let buf = '';
  let inMark = false;

  const flush = (key: number) => {
    if (!buf) return;
    parts.push(
      inMark ? (
        <mark key={key} className="code-hit-mark">
          {buf}
        </mark>
      ) : (
        <React.Fragment key={key}>{buf}</React.Fragment>
      ),
    );
    buf = '';
  };

  for (let i = 0; i < text.length; i++) {
    const marked = idxSet.has(i);
    if (marked !== inMark) {
      flush(i);
      inMark = marked;
    }
    buf += text[i];
  }
  flush(text.length);
  return parts;
}

export interface CodeSearchProps {
  open: boolean;
  initialMode: CodeSearchMode;
  repos: CodeRepo[];
  selectedRoots: string[];
  onSelectResult?: (repoId: string, path: string, line?: number, searchQuery?: string) => void;
  onSelectHit?: (repoId: string, path: string, line?: number, searchQuery?: string) => void;
  onToggleRoot: (ids: string[]) => void;
  onClose: () => void;
}

export function CodeSearch({
  open,
  initialMode,
  repos,
  selectedRoots,
  onSelectResult,
  onSelectHit,
  onToggleRoot,
  onClose,
}: CodeSearchProps) {
  const { mounted, closing } = usePresence(open);
  const [mode, setMode] = useState<CodeSearchMode>(initialMode);
  const [query, setQuery] = useState('');
  const [queryMode, setQueryMode] = useState<CodeSearchQueryMode>(
    initialMode === 'files' ? 'fuzzy' : 'plain',
  );
  const [allRepos, setAllRepos] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [sgRan, setSgRan] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setQueryMode(initialMode === 'files' ? 'fuzzy' : 'plain');
      setActiveIdx(0);
      setSgRan(false);
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 20);
    }
  }, [open, initialMode]);

  const activeRepos = useMemo(
    () => (allRepos ? repos : repos.filter((r) => selectedRoots.includes(r.id))),
    [allRepos, repos, selectedRoots],
  );

  const { hits, regexFallback, regexError } = useMemo<{
    hits: SearchHit[];
    regexFallback: boolean;
    regexError: string | null;
  }>(() => {
    const q = query.trim();
    let re: RegExp | null = null;
    let fallback = false;
    let errMsg: string | null = null;

    if (q && queryMode === 'regex') {
      try {
        re = new RegExp(q, caseSensitive ? '' : 'i');
      } catch (err) {
        fallback = true;
        errMsg = err instanceof Error ? err.message : 'Invalid regular expression';
      }
    }

    const effectiveMode: CodeSearchQueryMode = fallback ? 'plain' : queryMode;

    if (mode === 'files') {
      const out: SearchHit[] = [];
      for (const r of activeRepos) {
        for (const f of r.files) {
          const fullLabel = `${r.name}/${f.path}`;
          if (!q) {
            out.push({ repoId: r.id, repoName: r.name, path: f.path, score: 0 });
            continue;
          }

          if (effectiveMode === 'fuzzy') {
            const pathMatch = fuzzyMatchPath(f.path, q);
            const fullMatch = fuzzyMatchPath(fullLabel, q);
            if (!pathMatch.matched && !fullMatch.matched) continue;
            if (pathMatch.matched && (!fullMatch.matched || pathMatch.score + 4 >= fullMatch.score)) {
              const offset = r.name.length + 1;
              out.push({
                repoId: r.id,
                repoName: r.name,
                path: f.path,
                score: pathMatch.score + 4,
                pathIndices: pathMatch.indices.map((idx) => idx + offset),
              });
            } else {
              out.push({
                repoId: r.id,
                repoName: r.name,
                path: f.path,
                score: fullMatch.score,
                pathIndices: fullMatch.indices,
              });
            }
          } else if (effectiveMode === 'regex' && re) {
            if (re.test(fullLabel)) {
              out.push({ repoId: r.id, repoName: r.name, path: f.path, score: 0 });
            }
          } else {
            const hay = caseSensitive ? fullLabel : fullLabel.toLowerCase();
            const needle = caseSensitive ? q : q.toLowerCase();
            const idx = hay.indexOf(needle);
            if (idx !== -1) {
              const indices: number[] = [];
              for (let k = 0; k < needle.length; k++) indices.push(idx + k);
              out.push({
                repoId: r.id,
                repoName: r.name,
                path: f.path,
                score: -idx,
                pathIndices: indices,
              });
            }
          }
        }
      }

      if (q && (effectiveMode === 'fuzzy' || effectiveMode === 'plain')) {
        out.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
      }

      return { hits: out.slice(0, 200), regexFallback: fallback, regexError: errMsg };
    }

    if (mode === 'sourcegraph' && !sgRan) {
      return { hits: [], regexFallback: false, regexError: null };
    }
    if (!q) {
      return { hits: [], regexFallback: false, regexError: null };
    }

    const out: SearchHit[] = [];
    const plainNeedle = caseSensitive ? q : q.toLowerCase();

    for (const r of activeRepos) {
      for (const f of r.files) {
        const lines = f.content.split('\n');
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          let matched = false;
          let score = 0;

          if (effectiveMode === 'regex' && re) {
            matched = re.test(line);
          } else if (effectiveMode === 'fuzzy') {
            const fm = fuzzyMatchPath(line, q);
            matched = fm.matched;
            score = fm.score;
          } else {
            const hay = caseSensitive ? line : line.toLowerCase();
            matched = hay.includes(plainNeedle);
          }

          if (matched) {
            out.push({
              repoId: r.id,
              repoName: r.name,
              path: f.path,
              line: i + 1,
              snippet: line.trim(),
              score,
            });
            if (out.length >= 200 && effectiveMode !== 'fuzzy') break;
          }
        }
        if (out.length >= 200 && effectiveMode !== 'fuzzy') break;
      }
      if (out.length >= 200 && effectiveMode !== 'fuzzy') break;
    }

    if (effectiveMode === 'fuzzy') {
      out.sort((a, b) => b.score - a.score);
    }

    return { hits: out.slice(0, 200), regexFallback: fallback, regexError: errMsg };
  }, [mode, query, queryMode, activeRepos, caseSensitive, sgRan]);

  useEffect(() => {
    setActiveIdx(0);
  }, [hits.length, mode, query, queryMode, caseSensitive]);

  if (!mounted) return null;

  const commitHit = (hit?: SearchHit) => {
    if (!hit) return;
    const trimmed = query.trim();
    const seedQuery = mode !== 'files' && trimmed ? trimmed : undefined;
    (onSelectResult ?? onSelectHit)?.(hit.repoId, hit.path, hit.line, seedQuery);
    onClose();
  };

  const handleModeSwitch = (nextMode: CodeSearchMode) => {
    setMode(nextMode);
    setQueryMode(nextMode === 'files' ? 'fuzzy' : 'plain');
    setSgRan(false);
  };

  return (
    <div className={`overlay${closing ? ' closing' : ''}`} onClick={onClose}>
      <div
        className={`dialog code-search-dialog${closing ? ' closing' : ''}`}
        role="dialog"
        aria-label="Code search"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          } else if (e.altKey && e.key.toLowerCase() === 'r') {
            e.preventDefault();
            setQueryMode((m) => (m === 'regex' ? (mode === 'files' ? 'fuzzy' : 'plain') : 'regex'));
          } else if (e.altKey && e.key.toLowerCase() === 'c') {
            e.preventDefault();
            setCaseSensitive((v) => !v);
          } else if (e.key === 'ArrowDown' || (e.ctrlKey && e.key.toLowerCase() === 'n')) {
            e.preventDefault();
            if (hits.length > 0) setActiveIdx((i) => (i + 1) % hits.length);
          } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key.toLowerCase() === 'p')) {
            e.preventDefault();
            if (hits.length > 0) setActiveIdx((i) => (i - 1 + hits.length) % hits.length);
          } else if (e.key === 'PageDown') {
            e.preventDefault();
            if (hits.length > 0) setActiveIdx((i) => Math.min(hits.length - 1, i + 10));
          } else if (e.key === 'PageUp') {
            e.preventDefault();
            if (hits.length > 0) setActiveIdx((i) => Math.max(0, i - 10));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (mode === 'sourcegraph' && !sgRan) {
              setSgRan(true);
            } else {
              commitHit(hits[activeIdx]);
            }
          }
        }}
      >
        <div className="code-search-tabs">
          {(['files', 'grep', 'sourcegraph'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={`code-search-tab${mode === m ? ' active' : ''}`}
              onClick={() => handleModeSwitch(m)}
            >
              {m === 'files' ? 'Files' : m === 'grep' ? 'Content' : 'Sourcegraph'}
            </button>
          ))}
          <div className="code-search-tabs-right">
            <label className="code-search-all">
              <input
                type="checkbox"
                checked={allRepos}
                onChange={(e) => setAllRepos(e.target.checked)}
              />
              <span>All repositories</span>
            </label>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close code search">
              <Icon name="close" size={14} />
            </button>
          </div>
        </div>

        <div className="code-search-input-row">
          <Icon name="search" size={16} />
          <input
            ref={inputRef}
            type="text"
            className="field-input"
            placeholder={
              mode === 'files'
                ? 'Search file paths…'
                : mode === 'grep'
                  ? 'Search file contents…'
                  : 'Sourcegraph query (press Enter to run)…'
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSgRan(false);
            }}
          />
          <div className="code-search-modes" role="group" aria-label="Query mode">
            {(['plain', 'regex', 'fuzzy'] as const).map((qm) => (
              <button
                key={qm}
                type="button"
                className={`code-find-opt${queryMode === qm ? ' active' : ''}`}
                aria-pressed={queryMode === qm}
                title={
                  qm === 'plain'
                    ? 'Plain text match'
                    : qm === 'regex'
                      ? 'Regular expression (Alt+R)'
                      : 'Fuzzy subsequence match'
                }
                onClick={() => setQueryMode(qm)}
              >
                {qm === 'plain' ? 'Plain' : qm === 'regex' ? '.*' : 'Fuzzy'}
              </button>
            ))}
            <button
              type="button"
              className={`code-find-opt${caseSensitive ? ' active' : ''}`}
              aria-pressed={caseSensitive}
              title="Case sensitive (Alt+C)"
              onClick={() => setCaseSensitive((v) => !v)}
            >
              Aa
            </button>
          </div>
        </div>

        {regexFallback && (
          <div className="code-search-notice" role="status">
            Invalid regular expression{regexError ? ` (${regexError})` : ''} — falling back to plain-text search.
          </div>
        )}

        {!allRepos && (
          <div className="code-search-roots">
            <span className="section-label">Roots ({selectedRoots.length}/8):</span>
            {repos.map((r) => {
              const on = selectedRoots.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`repo-chip${on ? ' active' : ''}`}
                  aria-pressed={on}
                  onClick={() => {
                    const next = on
                      ? selectedRoots.filter((id) => id !== r.id)
                      : [...selectedRoots, r.id].slice(0, 8);
                    onToggleRoot(next);
                  }}
                >
                  {r.name}
                </button>
              );
            })}
          </div>
        )}

        <div className="code-search-results">
          {mode === 'sourcegraph' && !sgRan ? (
            <div className="code-search-empty">
              Press <kbd>Enter</kbd> to run Sourcegraph search across indexed repositories
            </div>
          ) : hits.length === 0 ? (
            <div className="code-search-empty">
              {query.trim() ? 'No matches found' : 'Type to search indexed files'}
            </div>
          ) : (
            hits.map((h, idx) => {
              const fullPath = `${h.repoName}/${h.path}`;
              return (
                <button
                  key={`${h.repoId}-${h.path}-${h.line ?? 0}-${idx}`}
                  type="button"
                  className={`code-hit${idx === activeIdx ? ' active' : ''}`}
                  onClick={() => commitHit(h)}
                >
                  <div className="code-hit-path">
                    <span>
                      {renderHighlightedText(fullPath, h.pathIndices)}
                      {h.line ? `:${h.line}` : ''}
                    </span>
                  </div>
                  {h.snippet && <div className="code-hit-snippet">{h.snippet}</div>}
                </button>
              );
            })
          )}
        </div>

        <div className="code-search-foot">
          <span className="tabular">
            {hits.length} result{hits.length === 1 ? '' : 's'}
          </span>
          <span>↑/↓ navigate · PgUp/PgDn ±10 · Enter open · Esc close</span>
        </div>
      </div>
    </div>
  );
}
