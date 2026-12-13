import React, { useMemo, useState } from 'react';
import type { AgentSession, PullRequest } from '../../shared/types.ts';
import { AnchoredDropdown } from './AnchoredDropdown.tsx';
import { Icon } from './Icons.tsx';
import './prs.css';

export function PrPanel({
  open,
  anchorRef,
  prs,
  sessions,
  onAddPr,
  onRefreshPr,
  onDismissPr,
  onOpenSession,
  onClose,
}: {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  prs: PullRequest[];
  sessions: AgentSession[];
  onAddPr: (url: string) => boolean;
  onRefreshPr: (id: string) => void;
  onDismissPr: (id: string, dismissed: boolean) => void;
  onOpenSession: (sessionId: string) => void;
  onClose: () => void;
}) {
  const [urlInput, setUrlInput] = useState('');

  const { active, done, dismissed } = useMemo(() => {
    const a: PullRequest[] = [];
    const d: PullRequest[] = [];
    const dis: PullRequest[] = [];
    for (const p of prs) {
      if (p.dismissed) dis.push(p);
      else if (p.state === 'MERGED' || p.state === 'CLOSED') d.push(p);
      else a.push(p);
    }
    return { active: a, done: d, dismissed: dis };
  }, [prs]);

  const renderPrRow = (pr: PullRequest) => {
    const sourceSession = pr.sourceSessionId
      ? sessions.find((s) => s.id === pr.sourceSessionId)
      : undefined;
    const pendingReviewChecks = pr.reviewChecks.filter((c) => c.status !== 'approved');

    return (
      <div key={pr.id} className="pr-row">
        <div className="pr-row-top">
          <a href={pr.url} target="_blank" rel="noreferrer" className="pr-repo-num">
            <Icon name="pr" size={13} />
            {pr.owner}/{pr.repo} #{pr.number}
          </a>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button
              type="button"
              className="icon-btn"
              title="Refresh PR"
              onClick={() => onRefreshPr(pr.id)}
            >
              <Icon name="refresh" size={13} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title={pr.dismissed ? 'Restore PR' : 'Dismiss PR'}
              onClick={() => onDismissPr(pr.id, !pr.dismissed)}
            >
              <Icon name={pr.dismissed ? 'restore' : 'close'} size={13} />
            </button>
          </div>
        </div>

        <div className="pr-title">{pr.title}</div>

        <div className="pr-badges">
          <span
            className={`pr-badge${
              pr.state === 'MERGED'
                ? ' merged'
                : pr.state === 'OPEN'
                  ? ' ok'
                  : pr.state === 'DRAFT'
                    ? ''
                    : ' fail'
            }`}
          >
            {pr.state}
          </span>

          <span
            className={`pr-badge${
              pr.ciState === 'SUCCESS' ? ' ok' : pr.ciState === 'FAILURE' ? ' fail' : ' warn'
            }`}
          >
            CI {pr.ciState.toLowerCase()}
          </span>

          {pendingReviewChecks.length > 0 ? (
            <span className="pr-badge warn">
              Needs approval ({pendingReviewChecks.map((c) => c.name).join(', ')})
            </span>
          ) : pr.reviewDecision === 'APPROVED' ? (
            <span className="pr-badge ok">Approved</span>
          ) : (
            <span className="pr-badge">Review required</span>
          )}
        </div>

        {pr.astra && (
          <div className="pr-astra">
            <div className="pr-astra-row">
              <span>
                Astra <code style={{ fontSize: 11 }}>{pr.astra.headSha.slice(0, 7)}</code> ·{' '}
                {pr.astra.completed}/{pr.astra.total} reviewers
              </span>
              <div className="pr-astra-counts">
                {pr.astra.blockers > 0 && (
                  <span className="sev-pill sev-blocker">{pr.astra.blockers} blocker</span>
                )}
                {pr.astra.majors > 0 && (
                  <span className="sev-pill sev-major">{pr.astra.majors} major</span>
                )}
                {pr.astra.minors > 0 && (
                  <span className="sev-pill sev-minor">{pr.astra.minors} minor</span>
                )}
              </div>
            </div>
            {pr.astra.reviewers.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {pr.astra.reviewers.map((rev) => (
                  <button
                    key={rev.sessionId}
                    type="button"
                    className="smart-link"
                    onClick={() => {
                      onOpenSession(rev.sessionId);
                      onClose();
                    }}
                  >
                    <Icon name="worker" size={11} />
                    {rev.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {sourceSession && (
          <div className="pr-row-foot">
            <span>
              From{' '}
              <button
                type="button"
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: 'var(--accent-text)',
                  cursor: 'pointer',
                  fontSize: 'inherit',
                }}
                onClick={() => {
                  onOpenSession(sourceSession.id);
                  onClose();
                }}
              >
                {sourceSession.name}
              </button>
            </span>
            <span style={{ fontFamily: 'var(--mono)' }}>{pr.headRefName}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <AnchoredDropdown
      open={open}
      anchorRef={anchorRef}
      align="right"
      className="prs-dropdown"
      onClose={onClose}
    >
      <div className="dropdown-head">
        <h2 className="dropdown-title">Pull Requests</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close pull requests">
          <Icon name="close" size={15} />
        </button>
      </div>

      <div className="dropdown-body">
        <form
          className="pr-add-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (onAddPr(urlInput)) setUrlInput('');
          }}
        >
          <input
            type="url"
            className="field-input"
            placeholder="Add PR URL (github.com or coinbase.ghe.com)…"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
          />
          <button type="submit" className="primary small" disabled={!urlInput.trim()}>
            Add
          </button>
        </form>

        <div className="pr-section">
          <span className="section-label">Active ({active.length})</span>
          {active.length === 0 ? (
            <div className="dropdown-empty" style={{ padding: 12 }}>
              No active PRs
            </div>
          ) : (
            active.map(renderPrRow)
          )}
        </div>

        {done.length > 0 && (
          <div className="pr-section">
            <span className="section-label">Done ({done.length})</span>
            {done.map(renderPrRow)}
          </div>
        )}

        {dismissed.length > 0 && (
          <details className="closed-questions">
            <summary>Dismissed ({dismissed.length})</summary>
            <div className="pr-section" style={{ marginTop: 8 }}>
              {dismissed.map(renderPrRow)}
            </div>
          </details>
        )}
      </div>
    </AnchoredDropdown>
  );
}
