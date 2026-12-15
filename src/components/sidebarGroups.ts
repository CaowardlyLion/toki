import type { AgentView } from '../../shared/types.ts';

export type SidebarTab = 'all' | 'supervised' | 'archived';
export type RowAction = 'archive' | 'restore' | null;

export interface SessionGroup {
  key: string;
  label: string;
  sessions: AgentView[];
}

export function isWorkingAgent(a: AgentView): boolean {
  const state = a.lifecycle ?? a.state;
  return state === 'working' || a.state === 'working' || (Boolean(a.compacting) && !a.done);
}

export function isNeedsAttentionAgent(a: AgentView): boolean {
  const state = a.lifecycle ?? a.state;
  return (
    state === 'needs_attention' ||
    a.state === 'needs_attention' ||
    state === 'error' ||
    a.state === 'error'
  );
}

export function isDoneAgent(a: AgentView): boolean {
  const state = a.lifecycle ?? a.state;
  return Boolean(a.done) || state === 'done' || a.state === 'done';
}

export function canArchiveAgent(a: AgentView): boolean {
  if (a.isManager) return false;
  if (isWorkingAgent(a)) return false;
  return true;
}

export function rowActionFor(a: AgentView): RowAction {
  if (a.isManager) return null;
  if (a.archived) return 'restore';
  if (!canArchiveAgent(a)) return null;
  return 'archive';
}

function matchesSidebarQuery(s: AgentView, q: string): boolean {
  if (!q) return true;
  return (
    s.name.toLowerCase().includes(q) ||
    s.repoName.toLowerCase().includes(q) ||
    s.repo.toLowerCase().includes(q) ||
    (s.branch ? s.branch.toLowerCase().includes(q) : false)
  );
}

export function filterSidebarSessions(
  sessions: AgentView[],
  tab: SidebarTab,
  query: string,
): AgentView[] {
  const q = query.trim().toLowerCase();
  if (tab === 'archived') {
    return sessions.filter((s) => s.archived && matchesSidebarQuery(s, q));
  }
  if (tab === 'supervised') {
    return sessions.filter(
      (s) => !s.archived && (Boolean(s.isManager) || s.supervised) && matchesSidebarQuery(s, q),
    );
  }
  return sessions.filter((s) => !s.archived && matchesSidebarQuery(s, q));
}

export function filterAndGroupSessions(
  sessions: AgentView[],
  tab: SidebarTab,
  query: string,
): SessionGroup[] {
  const q = query.trim().toLowerCase();
  const shown = filterSidebarSessions(sessions, tab, query);

  if (tab === 'archived') {
    if (shown.length === 0) return [];
    return [{ key: 'archived', label: 'Archived', sessions: shown }];
  }

  const groups: SessionGroup[] = [];

  const managers = shown.filter((s) => Boolean(s.isManager));
  if (managers.length > 0) {
    groups.push({ key: 'manager', label: '', sessions: managers });
  }

  const nonManagers = shown.filter((s) => !s.isManager);
  const needs = nonManagers.filter((s) => isNeedsAttentionAgent(s));
  if (needs.length > 0) {
    groups.push({ key: 'needs', label: 'Needs you', sessions: needs });
  }

  const workers = nonManagers.filter((s) => !isNeedsAttentionAgent(s));
  if (workers.length > 0) {
    groups.push({ key: 'workers', label: 'Workers', sessions: workers });
  }

  if (q) {
    const archivedHits = sessions.filter((s) => s.archived && matchesSidebarQuery(s, q));
    if (archivedHits.length > 0) {
      groups.push({ key: 'archived', label: 'Archived', sessions: archivedHits });
    }
  }

  return groups;
}
