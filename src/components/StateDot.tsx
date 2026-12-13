import React from 'react';
import type { AgentSession } from '../../shared/types.ts';

export function StateDot({ session }: { session: AgentSession }) {
  let cls = 'dot-idle';
  if (session.state === 'error') cls = 'dot-error';
  else if (session.state === 'needs_attention') cls = 'dot-needs';
  else if (session.compacting && !session.done) cls = 'dot-working';
  else if (session.state === 'working') cls = 'dot-working';
  else if (session.done || session.state === 'done') cls = 'dot-done';
  return <span className={`state-dot ${cls}`} aria-hidden="true" />;
}

export function stateLabel(session: AgentSession): string {
  if (session.state === 'needs_attention' && session.attentionReason === 'prompt') {
    return 'Needs approval';
  }
  if (session.state === 'needs_attention') return 'Needs you';
  if (session.compacting && !session.done && !session.approval) {
    return 'Compacting context';
  }
  if (session.state === 'working') return 'Working';
  if (session.done || session.state === 'done') return 'Done';
  if (session.state === 'error') return 'Error';
  return 'Idle';
}
