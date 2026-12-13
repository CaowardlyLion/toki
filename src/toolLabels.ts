import type { ToolCallRecord } from '../shared/types.ts';

const LABELS: Record<string, string> = {
  read_file: 'Read',
  edit_file: 'Edit',
  write_file: 'Write',
  bash: 'Shell',
  run_command: 'Shell',
  grep: 'Search',
  find_files: 'Find',
  mux_write_to_session: 'Dispatch',
  mux_list_sessions: 'Sessions',
  mux_spawn_session: 'Spawn',
  html_render: 'Preview',
  gh_pr_status: 'Pull Request',
};

export const AGENT_CONTROL_TOOLS = new Set([
  'mux_write_to_session',
  'mux_spawn_session',
  'mux_interrupt_session',
  'mux_stop_session',
]);

export function toolLabel(name: string): string {
  return LABELS[name] ?? name.replace(/_/g, ' ');
}

export function toolSummary(tool: ToolCallRecord): string {
  const inp = tool.input ?? {};
  if (typeof inp.path === 'string') return inp.path;
  if (typeof inp.command === 'string') return inp.command;
  if (typeof inp.query === 'string') return inp.query;
  if (typeof inp.pattern === 'string') return inp.pattern;
  if (typeof inp.session === 'string') return `${inp.session}: ${String(inp.message ?? '').slice(0, 60)}`;
  if (typeof inp.url === 'string') return inp.url;
  const firstVal = Object.values(inp).find((v) => typeof v === 'string');
  return typeof firstVal === 'string' ? firstVal.slice(0, 90) : '';
}
