import React from 'react';
import type { AgentSession } from '../../shared/types.ts';
import { Icon } from './Icons.tsx';

export function ApprovalNotice({
  session,
  onOpenSession,
}: {
  session: AgentSession;
  onOpenSession?: (sessionId: string) => void;
}) {
  if (!session.approval) return null;

  return (
    <div className="approval-banner" role="status">
      <div className="approval-banner-main">
        <div className="approval-banner-title">
          <Icon name="approval" size={14} />
          <span>{session.name} needs shell approval in Toshi</span>
        </div>
        <div className="approval-cmd">{session.approval.command.slice(0, 2000)}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
        <a
          href={session.approval.toshiUrl}
          className="warn small"
          style={{ textDecoration: 'none' }}
          onClick={(e) => {
            e.preventDefault();
            onOpenSession?.(session.id);
          }}
        >
          <Icon name="external" size={12} />
          Open in Toshi
        </a>
      </div>
    </div>
  );
}
