import React, { useEffect, useState } from 'react';
import type { CodeFileEntry, CodeRepo } from '../../shared/types.ts';
import type { FileLocMatch } from '../../shared/links.ts';
import { highlightLines } from '../highlight.ts';
import { usePresence } from '../usePresence.ts';
import { Icon } from './Icons.tsx';
import './bdocs.css';

export function FilePanel({
  loc,
  repos,
  onOpenInCode,
  onClose,
}: {
  loc: FileLocMatch | null;
  repos: CodeRepo[];
  onOpenInCode: (repoId: string, path: string, line?: number) => void;
  onClose: () => void;
}) {
  const { mounted, closing } = usePresence(Boolean(loc));
  const [highlighted, setHighlighted] = useState<string[] | null>(null);

  // Match file in mock repos
  let matchedRepo: CodeRepo | null = null;
  let matchedFile: CodeFileEntry | null = null;
  if (loc) {
    for (const r of repos) {
      for (const f of r.files) {
        if (loc.path.endsWith(f.path) || loc.path === `${r.path}/${f.path}`) {
          matchedRepo = r;
          matchedFile = f;
          break;
        }
      }
      if (matchedFile) break;
    }
  }

  useEffect(() => {
    let alive = true;
    setHighlighted(null);
    if (!matchedFile) return;
    highlightLines(matchedFile.content, matchedFile.language).then((res) => {
      if (alive) setHighlighted(res);
    });
    return () => {
      alive = false;
    };
  }, [matchedFile]);

  if (!mounted || !loc) return null;

  const lines = matchedFile ? matchedFile.content.split('\n') : [];
  const startLine = loc.line ?? -1;
  const endLine = loc.endLine ?? loc.line ?? -1;

  return (
    <aside className={`side-doc-panel${closing ? ' closing' : ''}`} aria-label="Local file panel">
      <div className="panel-head">
        <div className="panel-head-left">
          <Icon name="file" size={15} />
          <span className="panel-head-title" style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>
            {matchedFile ? matchedFile.path : loc.path.split('/').slice(-2).join('/')}
          </span>
        </div>
        <div className="panel-head-actions">
          {matchedRepo && matchedFile && (
            <button
              type="button"
              className="ghost small"
              onClick={() => {
                onOpenInCode(matchedRepo!.id, matchedFile!.path, loc.line);
                onClose();
              }}
            >
              <Icon name="code" size={13} />
              Open in Code
            </button>
          )}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close file panel">
            <Icon name="close" size={15} />
          </button>
        </div>
      </div>

      <div className="panel-meta-strip">
        <span style={{ fontFamily: 'var(--mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {loc.path}
        </span>
        {loc.line && (
          <span className="tabular">
            L{loc.line}
            {loc.endLine ? `–L${loc.endLine}` : ''}
          </span>
        )}
      </div>

      <div className="file-panel-body">
        {matchedFile ? (
          <div className="file-panel-code">
            {lines.map((line, idx) => {
              const ln = idx + 1;
              const isHl = startLine > 0 && ln >= startLine && ln <= endLine;
              return (
                <div key={idx} className={`file-line${isHl ? ' is-highlighted' : ''}`}>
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
        ) : (
          <div className="dropdown-empty">
            File preview unavailable in disconnected mock index for <code>{loc.path}</code>
          </div>
        )}
      </div>
    </aside>
  );
}
