import type { AgentView } from '../../shared/types.ts';
import { isDoneAgent, isNeedsAttentionAgent, isWorkingAgent } from './sidebarGroups.ts';

export type DotState = 'working' | 'needs_attention' | 'idle' | 'done';

export function stateDotKind(agent: AgentView): DotState {
  if (isNeedsAttentionAgent(agent)) return 'needs_attention';
  if (isWorkingAgent(agent)) return 'working';
  if (isDoneAgent(agent)) return 'done';
  return 'idle';
}

export function stateLabel(agent: AgentView): string {
  const state = agent.lifecycle ?? agent.state;
  if ((state === 'needs_attention' || agent.state === 'needs_attention') && agent.attentionReason === 'prompt') {
    return 'Needs approval';
  }
  if (state === 'needs_attention' || agent.state === 'needs_attention') {
    return 'Needs you';
  }
  if (state === 'error' || agent.state === 'error') {
    return 'Error';
  }
  if (agent.compacting && !agent.done && !agent.approval) {
    return 'Compacting context';
  }
  if (state === 'working' || agent.state === 'working') {
    return 'Working';
  }
  if (isDoneAgent(agent)) {
    return 'Done';
  }
  return 'Idle';
}

export function StateDot({
  agent,
  session,
  className,
}: {
  agent?: AgentView;
  session?: AgentView;
  className?: string;
}) {
  const target = agent ?? session;
  if (!target) return null;

  const kind = stateDotKind(target);
  const cls =
    kind === 'needs_attention'
      ? 'dot-needs'
      : kind === 'working'
        ? 'dot-working'
        : kind === 'done'
          ? 'dot-done'
          : 'dot-idle';
  const label = stateLabel(target);

  return (
    <span
      className={`state-dot ${cls}${className ? ` ${className}` : ''}`}
      title={label}
      aria-label={label}
    />
  );
}
