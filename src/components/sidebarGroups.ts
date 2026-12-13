import type { AgentSession } from '../../shared/types.ts';

export type SidebarTab = 'all' | 'supervised' | 'archived';

export interface SessionGroup {
  key: string;
  label: string;
  sessions: AgentSession[];
  emptyText?: string;
}

function sortManagerFirst(list: AgentSession[]): AgentSession[] {
  return [...list].sort((a, b) => {
    if (a.isManager && !b.isManager) return -1;
    if (!a.isManager && b.isManager) return 1;
    return 0;
  });
}

export function filterAndGroupSessions(
  sessions: AgentSession[],
  tab: SidebarTab,
  query: string,
): SessionGroup[] {
  const q = query.trim().toLowerCase();
  const matchesQuery = (s: AgentSession) =>
    !q ||
    s.name.toLowerCase().includes(q) ||
    s.repoName.toLowerCase().includes(q) ||
    s.repo.toLowerCase().includes(q);

  if (tab === 'archived') {
    const archived = sessions.filter((s) => s.archived && matchesQuery(s));
    if (archived.length > 0) {
      return [{ key: 'archived', label: 'ARCHIVED', sessions: archived }];
    }
    return q ? [] : [{ key: 'archived', label: 'ARCHIVED', sessions: [], emptyText: 'No archived sessions.' }];
  }

  const primary =
    tab === 'supervised'
      ? sessions.filter((s) => !s.archived && (s.isManager || s.supervised) && matchesQuery(s))
      : sessions.filter((s) => !s.archived && matchesQuery(s));

  const needs = sortManagerFirst(
    primary.filter((s) => s.state === 'needs_attention' || s.state === 'error'),
  );
  const working = sortManagerFirst(
    primary.filter(
      (s) =>
        s.state !== 'needs_attention' &&
        s.state !== 'error' &&
        (s.state === 'working' || (Boolean(s.compacting) && !s.done)),
    ),
  );
  const idle = sortManagerFirst(
    primary.filter(
      (s) =>
        s.state !== 'needs_attention' &&
        s.state !== 'error' &&
        s.state !== 'working' &&
        !(Boolean(s.compacting) && !s.done),
    ),
  );

  const groups: SessionGroup[] = [];

  if (!q) {
    groups.push({
      key: 'working',
      label: 'WORKING',
      sessions: working,
      emptyText: 'No agents are here.',
    });
    groups.push({
      key: 'needs',
      label: 'NEEDS YOU',
      sessions: needs,
      emptyText: 'No agents are here.',
    });
    groups.push({
      key: 'idle',
      label: 'IDLE',
      sessions: idle,
      emptyText: 'No agents are here.',
    });
    return groups;
  }

  if (working.length > 0) groups.push({ key: 'working', label: 'WORKING', sessions: working });
  if (needs.length > 0) groups.push({ key: 'needs', label: 'NEEDS YOU', sessions: needs });
  if (idle.length > 0) groups.push({ key: 'idle', label: 'IDLE', sessions: idle });

  // Outside Archived, active search also appends matching archived sessions
  const archivedHits = sessions.filter((s) => s.archived && matchesQuery(s));
  if (archivedHits.length > 0) {
    groups.push({ key: 'archived-matches', label: 'ARCHIVED MATCHES', sessions: archivedHits });
  }

  return groups;
}
