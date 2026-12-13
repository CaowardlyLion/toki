import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CodeRepo } from '../../shared/types.ts';
import { usePresence } from '../usePresence.ts';
import { Icon } from './Icons.tsx';
import './code.css';

export type CodeSearchMode = 'files' | 'grep' | 'sourcegraph';

interface SearchHit {
  repoId: string;
  repoName: string;
  path: string;
  line?: number;
  snippet?: string;
}

export function CodeSearch({
  open,
  initialMode,
  repos,
  selectedRoots,
  onSelectHit,
  onToggleRoot,
  onClose,
}: {
  open: boolean;
  initialMode: CodeSearchMode;
  repos: CodeRepo[];
  selectedRoots: string[];
  onSelectHit: (repoId: string, path: string, line?: number) => void;
  onToggleRoot: (ids: string[]) => void;
  onClose: () => void;
}) {
  const { mounted, closing } = usePresence(open);
  const [mode, setMode] = useState<CodeSearchMode>(initialMode);
  const [query, setQuery] = useState('');
  const [allRepos, setAllRepos] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [matchCase, setMatchCase] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [sgRan, setSgRan] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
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

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim();
    if (mode === 'files') {
      const out: SearchHit[] = [];
      for (const r of activeRepos) {
        for (const f of r.files) {
          if (!q || f.path.toLowerCase().includes(q.toLowerCase()) || r.name.toLowerCase().includes(q.toLowerCase())) {
            out.push({ repoId: r.id, repoName: r.name, path: f.path });
          }
        }
      }
      return out.slice(0, 200);
    }

    if (mode === 'sourcegraph' && !sgRan) return [];
    if (!q) return [];

    let re: RegExp | null = null;
    if (useRegex) {
      try {
        re = new RegExp(q, matchCase ? '' : 'i');
      } catch {
        return [];
      }
    }

    const out: SearchHit[] = [];
    for (const r of activeRepos) {
      for (const f of r.files) {
        const lines = f.content.split('\n');
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          const ok = re
            ? re.test(line)
            : matchCase
              ? line.includes(q)
              : line.toLowerCase().includes(q.toLowerCase());
          if (ok) {
            out.push({
              repoId: r.id,
              repoName: r.name,
              path: f.path,
              line: i + 1,
              snippet: line.trim(),
            });
          }
        }
      }
    }
    return out.slice(0, 200);
  }, [mode, query, activeRepos, useRegex, matchCase, sgRan]);

  useEffect(() => {
    setActiveIdx(0);
  }, [hits.length, mode, query]);

  if (!mounted) return null;

  const commitHit = (hit?: SearchHit) => {
    if (!hit) return;
    onSelectHit(hit.repoId, hit.path, hit.line);
    onClose();
  };

  return (
    <div className={`overlay${closing ? ' closing' : ''}`} onClick={onClose}>
      <div
        className={`dialog code-search-dialog${closing ? ' closing' : ''}`}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.altKey && e.key.toLowerCase() === 'r' && mode === 'grep') {
            e.preventDefault();
            setUseRegex((v) => !v);
          } else if (e.altKey && e.key.toLowerCase() === 'c' && mode === 'grep') {
            e.preventDefault();
            setMatchCase((v) => !v);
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
              className={`side-tab${mode === m ? ' active' : ''}`}
              onClick={() => {
                setMode(m);
                setSgRan(false);
              }}
            >
              {m === 'files' ? 'Files' : m === 'grep' ? 'Content' : 'Sourcegraph'}
            </button>
          ))}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--muted)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={allRepos}
                onChange={(e) => setAllRepos(e.target.checked)}
                style={{ accentColor: 'var(--accent)' }}
              />
              All repositories
            </label>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close code search">
              <Icon name="close" size={14} />
            </button>
          </div>
        </div>

        <div className="code-search-input-row">
          <Icon name="search" size={15} />
          <input
            ref={inputRef}
            type="text"
            className="field-input"
            placeholder={
              mode === 'files'
                ? 'Fuzzy search file paths…'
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
          {mode === 'grep' && (
            <>
              <button
                type="button"
                className={`ghost small${useRegex ? ' active' : ''}`}
                style={useRegex ? { background: 'var(--accent-tint)', color: 'var(--accent-text)' } : undefined}
                title="Toggle Regex (Alt+R)"
                onClick={() => setUseRegex((v) => !v)}
              >
                .*
              </button>
              <button
                type="button"
                className={`ghost small${matchCase ? ' active' : ''}`}
                style={matchCase ? { background: 'var(--accent-tint)', color: 'var(--accent-text)' } : undefined}
                title="Match Case (Alt+C)"
                onClick={() => setMatchCase((v) => !v)}
              >
                Aa
              </button>
            </>
          )}
        </div>

        {!allRepos && (
          <div style={{ padding: '6px 18px', borderBottom: '1px solid var(--line)', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="section-label">Roots ({selectedRoots.length}/8):</span>
            {repos.map((r) => {
              const on = selectedRoots.includes(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`side-tab${on ? ' active' : ''}`}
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
            <div className="dropdown-empty">
              Press <kbd>Enter</kbd> to run Sourcegraph search across mock repositories
            </div>
          ) : hits.length === 0 ? (
            <div className="dropdown-empty">
              {query.trim() ? 'No matches found' : 'Type to search indexed files'}
            </div>
          ) : (
            hits.map((h, idx) => (
              <button
                key={`${h.repoId}-${h.path}-${h.line ?? 0}-${idx}`}
                type="button"
                className={`code-hit${idx === activeIdx ? ' active' : ''}`}
                onClick={() => commitHit(h)}
              >
                <div className="code-hit-path">
                  <span>
                    {h.repoName}/{h.path}
                    {h.line ? `:${h.line}` : ''}
                  </span>
                </div>
                {h.snippet && <div className="code-hit-snippet">{h.snippet}</div>}
              </button>
            ))
          )}
        </div>

        <div className="code-status-bar">
          <span>{hits.length} result{hits.length === 1 ? '' : 's'}</span>
          <span>↑/↓ navigate · PgUp/PgDn ±10 · Enter open · Esc close</span>
        </div>
      </div>
    </div>
  );
}
