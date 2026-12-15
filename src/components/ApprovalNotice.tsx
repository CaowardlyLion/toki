import { useState } from 'react';
import type { AgentView } from '../../shared/types.ts';
import { tokiClient } from '../api.ts';
import { Icon } from './icons.tsx';

export function ApprovalNotice({
  session,
  onOpenSession,
  onAnswer,
}: {
  session: AgentView;
  onOpenSession?: (sessionId: string) => void;
  onAnswer?: (option: string) => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session.approval) return null;

  const { approval } = session;
  const live = approval.live;

  const handleOption = async (opt: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (onAnswer) {
        await onAnswer(opt);
      } else {
        tokiClient.emitToast(`Sent "${opt}" to ${session.name}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send approval response');
    } finally {
      setBusy(false);
    }
  };

  if (live) {
    return (
      <div className="approval" role="status">
        <div className="approval-head">
          <Icon name="approval" size={14} />
          <span>{live.title}</span>
        </div>
        {live.text && <div className="approval-body">{live.text}</div>}
        {approval.command && (
          <pre className="approval-cmd">{approval.command.slice(0, 2000)}</pre>
        )}
        <div className="approval-actions">
          {live.options?.map((opt, idx) => (
            <button
              key={opt}
              type="button"
              className={idx === 0 ? 'primary small' : 'ghost small'}
              disabled={busy}
              onClick={() => handleOption(opt)}
            >
              {opt}
            </button>
          ))}
          <a
            href={approval.toshiUrl}
            className="link-btn small"
            onClick={(e) => {
              e.preventDefault();
              onOpenSession?.(session.id);
            }}
          >
            Open in Toshi
          </a>
        </div>
        {error && (
          <div className="approval-error" role="alert">
            {error}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="approval" role="status">
      <div className="approval-head">
        <Icon name="approval" size={14} />
        <span>{session.name} needs shell approval in Toshi</span>
      </div>
      {approval.command && (
        <pre className="approval-cmd">{approval.command.slice(0, 2000)}</pre>
      )}
      <div className="approval-actions">
        <a
          href={approval.toshiUrl}
          className="warn small"
          onClick={(e) => {
            e.preventDefault();
            onOpenSession?.(session.id);
          }}
        >
          Open in Toshi
        </a>
      </div>
    </div>
  );
}
