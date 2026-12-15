import React, { useMemo, useState } from 'react';
import type { AgentView, PrReviewSummary, PrView } from '../../shared/types.ts';
import { AnchoredDropdown } from './AnchoredDropdown.tsx';
import { Icon } from './icons.tsx';
import './prs.css';

function getReviewSummary(pr: PrView): PrReviewSummary | null {
  return pr.reviews ?? pr.astra ?? null;
}

function getReviewStatus(pr: PrView): { tone: 'ok' | 'fail' | 'warn'; label: string } {
  const changesCheck = pr.reviewChecks.some((c) => c.status === 'changes_requested');
  if (pr.reviewDecision === 'changes_requested' || changesCheck) {
    return { tone: 'fail', label: 'Changes requested' };
  }

  const pendingChecks = pr.reviewChecks.filter((c) => c.status !== 'approved');
  if (pendingChecks.length > 0) {
    const names = pendingChecks.map((c) => c.name).join(', ');
    return { tone: 'warn', label: `Needs approval (${names})` };
  }

  if (pr.reviewDecision === 'approved') {
    return { tone: 'ok', label: 'Approved' };
  }

  return { tone: 'warn', label: 'Review required' };
}

function getCiStatus(ciState: PrView['ciState']): { tone: 'ok' | 'fail' | 'warn'; label: string } | null {
  if (ciState === 'success') return { tone: 'ok', label: 'CI passing' };
  if (ciState === 'failure') return { tone: 'fail', label: 'CI failing' };
  if (ciState === 'pending') return { tone: 'warn', label: 'CI pending' };
  return null;
}

function formatReviewOutcome(pr: PrView): {
  skipped: boolean;
  summaryText: string;
  failedText: string | null;
  findings: Array<{ tone: 'fail' | 'warn' | 'muted'; text: string }>;
  reviewers: PrReviewSummary['reviewers'];
} | null {
  const rev = getReviewSummary(pr);
  if (pr.reviewSkipped || rev?.skipped) {
    return {
      skipped: true,
      summaryText: 'Agent review skipped',
      failedText: null,
      findings: [],
      reviewers: rev?.reviewers ?? [],
    };
  }
  if (!rev) return null;

  const sha = rev.headSha ? rev.headSha.slice(0, 7) : '';
  const base =
    rev.total > 0
      ? `Agent review ${sha ? `(${sha}) ` : ''}${rev.completed}/${rev.total}`
      : `Agent review${sha ? ` (${sha})` : ''}`;

  const findings: Array<{ tone: 'fail' | 'warn' | 'muted'; text: string }> = [];
  if (rev.blockers > 0) {
    findings.push({
      tone: 'fail',
      text: `${rev.blockers} ${rev.blockers === 1 ? 'blocker' : 'blockers'}`,
    });
  }
  if (rev.majors > 0) {
    findings.push({
      tone: 'warn',
      text: `${rev.majors} ${rev.majors === 1 ? 'major' : 'majors'}`,
    });
  }
  if (rev.minors > 0) {
    findings.push({
      tone: 'muted',
      text: `${rev.minors} ${rev.minors === 1 ? 'minor' : 'minors'}`,
    });
  }

  const cleanComplete =
    rev.total > 0 &&
    rev.completed >= rev.total &&
    rev.failed === 0 &&
    rev.blockers === 0 &&
    rev.majors === 0 &&
    rev.minors === 0;

  return {
    skipped: false,
    summaryText: cleanComplete ? `${base}; found no problems.` : base,
    failedText: rev.failed > 0 ? `${rev.failed} failed` : null,
    findings,
    reviewers: rev.reviewers,
  };
}

export interface PrPanelProps {
  open: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  inline?: boolean;
  prs: PrView[];
  sessions: AgentView[];
  onAddPr: (url: string) => boolean | Promise<boolean>;
  onRefreshPr: (id: string) => void | Promise<void>;
  onDismissPr: (id: string, dismissed: boolean) => void | Promise<void>;
  onOpenSession: (sessionId: string) => void;
  onClose: () => void;
}

export function PrPanel({
  open,
  anchorRef,
  inline = false,
  prs,
  sessions,
  onAddPr,
  onRefreshPr,
  onDismissPr,
  onOpenSession,
  onClose,
}: PrPanelProps) {
  const [urlInput, setUrlInput] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);

  const { active, done, dismissed } = useMemo(() => {
    const a: PrView[] = [];
    const d: PrView[] = [];
    const dis: PrView[] = [];
    for (const p of prs) {
      if (p.dismissed) dis.push(p);
      else if (p.state === 'merged' || p.state === 'closed') d.push(p);
      else a.push(p);
    }
    return { active: a, done: d, dismissed: dis };
  }, [prs]);

  const runRowAction = async (id: string, fn: () => void | Promise<void>) => {
    if (busyIds.has(id)) return;
    setError(null);
    setBusyIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pull request action failed.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed || addBusy) return;
    setError(null);
    setAddBusy(true);
    try {
      const ok = await onAddPr(trimmed);
      if (ok) {
        setUrlInput('');
      } else {
        setError('Enter a valid github.com or coinbase.ghe.com pull request URL.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add pull request.');
    } finally {
      setAddBusy(false);
    }
  };

  const renderPrRow = (pr: PrView) => {
    const sourceSession = pr.sourceSessionId
      ? sessions.find((s) => s.id === pr.sourceSessionId)
      : undefined;
    const isCompleted = pr.state === 'merged' || pr.state === 'closed';
    const isBusy = busyIds.has(pr.id);
    const ci = !isCompleted ? getCiStatus(pr.ciState) : null;
    const review = !isCompleted ? getReviewStatus(pr) : null;
    const outcome = formatReviewOutcome(pr);

    return (
      <div key={pr.id} className={`pr-row${pr.dismissed ? ' dismissed' : ''}`}>
        <div className="pr-row-top">
          <a href={pr.url} target="_blank" rel="noopener noreferrer" className="pr-repo-num">
            <Icon name="pr" size={14} />
            <span>
              {pr.owner}/{pr.repo} #{pr.number}
            </span>
          </a>
          <div className="pr-row-actions">
            <button
              type="button"
              className="pr-action-btn"
              disabled={isBusy}
              title="Refresh PR"
              onClick={() => void runRowAction(pr.id, () => onRefreshPr(pr.id))}
            >
              Refresh
            </button>
            <button
              type="button"
              className="icon-btn"
              disabled={isBusy}
              title={pr.dismissed ? 'Restore PR' : 'Dismiss PR'}
              aria-label={pr.dismissed ? 'Restore PR' : 'Dismiss PR'}
              onClick={() => void runRowAction(pr.id, () => onDismissPr(pr.id, !pr.dismissed))}
            >
              <Icon name={pr.dismissed ? 'restore' : 'close'} size={14} />
            </button>
          </div>
        </div>

        <div className="pr-title">{pr.title}</div>

        <div className="pr-statuses">
          {isCompleted ? (
            <span className="pr-status">
              <span className={`pr-dot ${pr.state === 'merged' ? 'ok' : 'muted'}`} />
              <span>{pr.state === 'merged' ? 'Merged' : 'Closed'}</span>
            </span>
          ) : (
            <>
              {pr.state === 'draft' && (
                <span className="pr-status">
                  <span className="pr-dot pr-dot-muted" />
                  <span>Draft</span>
                </span>
              )}
              {ci && (
                <span className="pr-status">
                  <span className={`pr-dot pr-dot-${ci.tone}`} />
                  <span>{ci.label}</span>
                </span>
              )}
              {review && (
                <span className="pr-status">
                  <span className={`pr-dot pr-dot-${review.tone}`} />
                  <span>{review.label}</span>
                </span>
              )}
            </>
          )}
        </div>

        {outcome && (
          <div className="pr-review-line">
            <span className={outcome.skipped ? 'pr-review-muted' : undefined}>
              {outcome.summaryText}
            </span>
            {outcome.failedText && <span className="pr-review-fail"> · {outcome.failedText}</span>}
            {outcome.findings.length > 0 && (
              <span className="pr-review-findings">
                {' · '}
                {outcome.findings.map((f, idx) => (
                  <React.Fragment key={f.text}>
                    {idx > 0 && ', '}
                    <span className={`pr-finding-${f.tone}`}>{f.text}</span>
                  </React.Fragment>
                ))}
              </span>
            )}
            {outcome.reviewers.length > 0 && (
              <div className="pr-reviewers">
                {outcome.reviewers.map((rev) => (
                  <button
                    key={rev.sessionId}
                    type="button"
                    className="pr-session-link"
                    onClick={() => {
                      onOpenSession(rev.sessionId);
                      onClose();
                    }}
                  >
                    <Icon name="worker" size={14} />
                    <span>{rev.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {(sourceSession || pr.headRefName) && (
          <div className="pr-row-foot">
            {sourceSession ? (
              <span>
                From{' '}
                <button
                  type="button"
                  className="pr-session-link inline"
                  onClick={() => {
                    onOpenSession(sourceSession.id);
                    onClose();
                  }}
                >
                  {sourceSession.name}
                </button>
              </span>
            ) : (
              <span />
            )}
            <span className="pr-branch">{pr.headRefName}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <AnchoredDropdown
      open={open}
      anchorRef={anchorRef}
      inline={inline}
      align="right"
      ariaLabel="Pull requests"
      className="prs-dropdown"
      onClose={onClose}
    >
      <div className="pr-head">
        <h2 className="pr-heading">Pull requests</h2>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="Close pull requests"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      <form className="pr-add" onSubmit={(e) => void handleAddSubmit(e)}>
        <input
          type="url"
          className="field-input"
          placeholder="Add PR URL (github.com or coinbase.ghe.com)…"
          value={urlInput}
          disabled={addBusy}
          onChange={(e) => setUrlInput(e.target.value)}
        />
        <button type="submit" className="primary small" disabled={addBusy || !urlInput.trim()}>
          Add
        </button>
      </form>

      {error && (
        <div className="pr-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      )}

      <div className="pr-list">
        <div className="pr-section">
          <div className="section-label pr-section-label">Active ({active.length})</div>
          {active.length === 0 ? (
            <div className="pr-empty">No active pull requests</div>
          ) : (
            active.map(renderPrRow)
          )}
        </div>

        {done.length > 0 && (
          <div className="pr-section">
            <div className="section-label pr-section-label">Done ({done.length})</div>
            {done.map(renderPrRow)}
          </div>
        )}

        {dismissed.length > 0 && (
          <details className="pr-dismissed-group">
            <summary className="pr-dismissed-summary">Dismissed ({dismissed.length})</summary>
            <div className="pr-section">{dismissed.map(renderPrRow)}</div>
          </details>
        )}
      </div>
    </AnchoredDropdown>
  );
}
