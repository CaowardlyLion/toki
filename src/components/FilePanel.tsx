import { useEffect, useMemo, useRef, useState } from 'react';
import type { CodeFileEntry, CodeRepo } from '../../shared/types.ts';
import type { FileLocMatch } from '../../shared/links.ts';
import { highlightLines } from '../highlight.ts';
import { usePresence } from '../usePresence.ts';
import { Icon } from './icons.tsx';
import { Markdown, type MarkdownCallbacks } from './Markdown.tsx';
import './bdocs.css';

interface MatchedRepoFile {
  repo: CodeRepo;
  file: CodeFileEntry;
  priority: number;
}

const MARKDOWN_EXT_RE = /\.(?:md|mdx|markdown)$/i;

function findMatchingRepoFiles(loc: FileLocMatch | null, repos: CodeRepo[]): MatchedRepoFile[] {
  if (!loc) return [];
  const raw = loc.path.trim();
  const normalized = raw.replace(/^\.\//, '');
  if (!normalized) return [];

  const seen = new Set<string>();
  const hits: MatchedRepoFile[] = [];

  for (const repo of repos) {
    for (const file of repo.files) {
      const fullPath = `${repo.path}/${file.path}`;
      let priority = -1;

      if (raw === fullPath) {
        priority = 0;
      } else if (normalized === file.path) {
        priority = 1;
      } else if (fullPath.endsWith(`/${normalized}`) || file.path.endsWith(`/${normalized}`)) {
        priority = 2;
      } else if (raw.endsWith(`/${file.path}`) || raw === file.path) {
        priority = 3;
      }

      if (priority >= 0) {
        const key = `${repo.id}:${file.path}`;
        if (!seen.has(key)) {
          seen.add(key);
          hits.push({ repo, file, priority });
        }
      }
    }
  }

  hits.sort((a, b) => a.priority - b.priority || a.repo.name.localeCompare(b.repo.name));
  return hits;
}

export interface FilePanelProps {
  loc: FileLocMatch | null;
  repos: CodeRepo[];
  callbacks?: MarkdownCallbacks;
  onOpenInCode: (repoId: string, path: string, line?: number) => void;
  onClose: () => void;
}

export function FilePanel({
  loc,
  repos,
  callbacks,
  onOpenInCode,
  onClose,
}: FilePanelProps) {
  const { mounted, closing } = usePresence(Boolean(loc));
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [showSource, setShowSource] = useState(false);
  const [highlighted, setHighlighted] = useState<string[] | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const matches = useMemo(() => findMatchingRepoFiles(loc, repos), [loc, repos]);

  useEffect(() => {
    setSelectedIdx(0);
    setShowSource(Boolean(loc?.line));
  }, [loc?.path, loc?.line]);

  const activeMatch = matches[selectedIdx] ?? matches[0] ?? null;
  const matchedRepo = activeMatch?.repo ?? null;
  const matchedFile = activeMatch?.file ?? null;

  const isMarkdown = Boolean(matchedFile && MARKDOWN_EXT_RE.test(matchedFile.path));
  const renderMarkdown = isMarkdown && !loc?.line && !showSource;

  useEffect(() => {
    let alive = true;
    setHighlighted(null);
    if (!matchedFile || renderMarkdown) return;
    highlightLines(matchedFile.content, matchedFile.language).then((res) => {
      if (alive) setHighlighted(res);
    });
    return () => {
      alive = false;
    };
  }, [matchedFile, renderMarkdown]);

  useEffect(() => {
    if (!loc?.line || renderMarkdown) return;
    const target = bodyRef.current?.querySelector(`[data-file-line="${loc.line}"]`);
    target?.scrollIntoView({ block: 'center' });
  }, [loc?.line, matchedFile?.path, renderMarkdown]);

  const resolvedCallbacks = useMemo<MarkdownCallbacks>(
    () => callbacks ?? { sessions: [] },
    [callbacks],
  );

  if (!mounted || !loc) return null;

  const lines = matchedFile ? matchedFile.content.split('\n') : [];
  const startLine = loc.line ?? -1;
  const endLine = loc.endLine ?? loc.line ?? -1;
  const titleText = matchedFile
    ? matchedFile.path
    : loc.path.split('/').slice(-2).join('/');

  return (
    <aside
      className={`bdocs-panel file-panel${closing ? ' closing' : ''}`}
      aria-label="File preview panel"
    >
      <div className="bdocs-head">
        <div className="bdocs-head-left">
          <span className="bdocs-head-title file-panel-title" title={titleText}>
            {titleText}
          </span>
        </div>
        <div className="bdocs-head-actions">
          {isMarkdown && !loc.line && (
            <button
              type="button"
              className="ghost small"
              onClick={() => setShowSource((v) => !v)}
            >
              {renderMarkdown ? 'Source' : 'Preview'}
            </button>
          )}
          {matchedRepo && matchedFile && (
            <button
              type="button"
              className="ghost small"
              onClick={() => {
                onOpenInCode(matchedRepo.id, matchedFile.path, loc.line);
                onClose();
              }}
            >
              Open in Code
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close file panel"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      </div>

      <div className="bdocs-meta-strip">
        <span className="file-panel-path" title={loc.path}>
          {matchedRepo ? `${matchedRepo.name}/${matchedFile?.path ?? loc.path}` : loc.path}
        </span>
        {loc.line && (
          <span className="tabular">
            L{loc.line}
            {loc.endLine && loc.endLine !== loc.line ? `–L${loc.endLine}` : ''}
          </span>
        )}
      </div>

      {matches.length > 1 && (
        <div className="file-repo-chips" role="tablist" aria-label="Matching repositories">
          {matches.map((m, idx) => {
            const active = idx === (selectedIdx < matches.length ? selectedIdx : 0);
            return (
              <button
                key={`${m.repo.id}:${m.file.path}`}
                type="button"
                role="tab"
                aria-selected={active}
                className={`repo-chip${active ? ' active' : ''}`}
                onClick={() => setSelectedIdx(idx)}
              >
                {m.repo.name}
              </button>
            );
          })}
        </div>
      )}

      <div ref={bodyRef} className="file-panel-body">
        {matchedFile ? (
          renderMarkdown ? (
            <div className="file-panel-markdown">
              <Markdown text={matchedFile.content} callbacks={resolvedCallbacks} />
            </div>
          ) : (
            <div className="file-panel-code">
              {lines.map((line, idx) => {
                const ln = idx + 1;
                const isHl = startLine > 0 && ln >= startLine && ln <= endLine;
                return (
                  <div
                    key={idx}
                    data-file-line={ln}
                    className={`file-line${isHl ? ' is-highlighted' : ''}`}
                  >
                    <span className="file-line-num">{ln}</span>
                    {highlighted && highlighted[idx] !== undefined ? (
                      <span
                        className="file-line-code"
                        dangerouslySetInnerHTML={{ __html: highlighted[idx] || ' ' }}
                      />
                    ) : (
                      <span className="file-line-code">{line || ' '}</span>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="bdocs-empty">
            File preview unavailable for <code>{loc.path}</code>
          </div>
        )}
      </div>
    </aside>
  );
}
