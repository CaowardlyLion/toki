import type { ToolCallRecord } from '../shared/types.ts';
import {
  agentToolInput,
  isAgentControlTool,
  isHtmlRenderTool,
  mcpIdentity,
} from '../shared/toolCalls.ts';

export { isAgentControlTool, isHtmlRenderTool };

export const AGENT_CONTROL_TOOLS = new Set([
  'mux_write_to_session',
  'mux_spawn_session',
  'mux_interrupt_session',
  'mux_stop_session',
  'spawn_session',
  'write_to_session',
  'interrupt_session',
  'stop_session',
]);

const BASE_LABELS: Record<string, string> = {
  read: 'Read',
  read_file: 'Read',
  edit: 'Edit',
  edit_file: 'Edit',
  write: 'Write',
  write_file: 'Write',
  bash: 'Shell',
  run_command: 'Shell',
  shell: 'Shell',
  grep: 'Search',
  ripgrep: 'Search',
  find: 'Find',
  find_files: 'Find',
  glob: 'Find',
  ls: 'List',
  list_dir: 'List',
  html_render: 'Preview',
  render_html: 'Preview',
  web_search: 'Web search',
  search_web: 'Web search',
};

function shortPath(raw: string): string {
  const clean = raw.replace(/^\/Users\/[^/]+\//, '~/');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length <= 3) return clean;
  return `…/${parts.slice(-2).join('/')}`;
}

function stripLeadingShellPreamble(cmd: string): string {
  let rest = cmd.trim();
  // Strip leading `cd <dir> &&` or `cd <dir>;`
  rest = rest.replace(/^cd\s+(?:"[^"]*"|'[^']*'|\S+)\s*(?:&&|;)\s*/, '');
  // Strip leading env vars `FOO=bar BAZ=1 `
  rest = rest.replace(/^(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S+)\s+)+/, '');
  // Strip leading `timeout <n>` or `env`
  rest = rest.replace(/^(?:timeout\s+\S+|env)\s+/, '');
  return rest.trim();
}

export function bashPair(command: string): { label: string; summary: string } {
  const firstLine = command.split('\n')[0]?.trim() ?? '';
  const clean = stripLeadingShellPreamble(firstLine);
  if (!clean) return { label: 'Shell', summary: '' };

  const tokens = clean.split(/\s+/);
  const bin = tokens[0]?.replace(/^.*\//, '').toLowerCase() ?? '';
  const sub = tokens[1]?.toLowerCase() ?? '';
  const rest = tokens.slice(1).join(' ');
  const restAfterSub = tokens.slice(2).join(' ');

  if (bin === 'git') {
    const gitSub = sub === '-c' || sub === '-C' ? (tokens[3]?.toLowerCase() ?? '') : sub;
    const gitMap: Record<string, string> = {
      status: 'Git status',
      diff: 'Git diff',
      log: 'Git log',
      show: 'Git show',
      branch: 'Git branch',
      checkout: 'Git checkout',
      switch: 'Git switch',
      commit: 'Git commit',
      push: 'Git push',
      pull: 'Git pull',
      fetch: 'Git fetch',
      merge: 'Git merge',
      rebase: 'Git rebase',
      add: 'Git add',
      stash: 'Git stash',
      worktree: 'Git worktree',
      'rev-parse': 'Git rev-parse',
    };
    const label = gitMap[gitSub] ?? 'Git';
    return { label, summary: restAfterSub || rest };
  }

  if (bin === 'gh') {
    if (sub === 'pr') return { label: 'GitHub PR', summary: restAfterSub };
    if (sub === 'issue') return { label: 'GitHub issue', summary: restAfterSub };
    if (sub === 'run') return { label: 'GitHub Actions', summary: restAfterSub };
    return { label: 'GitHub', summary: rest };
  }

  if (bin === 'npm' || bin === 'pnpm' || bin === 'yarn' || bin === 'bun') {
    if (sub === 'test') return { label: 'Run tests', summary: restAfterSub || clean };
    if (sub === 'install' || sub === 'add' || sub === 'ci') {
      return { label: 'Install deps', summary: restAfterSub || clean };
    }
    if (sub === 'run' && tokens[2]) {
      const script = tokens[2];
      if (/test|spec|vitest|jest/i.test(script)) return { label: 'Run tests', summary: script };
      if (/build|compile/i.test(script)) return { label: 'Build', summary: script };
      if (/typecheck|tsc/i.test(script)) return { label: 'Typecheck', summary: script };
      if (/lint|format|check/i.test(script)) return { label: 'Lint', summary: script };
      return { label: `Run ${script}`, summary: tokens.slice(3).join(' ') };
    }
    return { label: `Run ${bin}`, summary: rest };
  }

  if (bin === 'npx' || bin === 'tsx') {
    if (sub === 'tsc' || sub === 'typecheck') return { label: 'Typecheck', summary: restAfterSub };
    if (sub === 'vitest' || sub === 'jest') return { label: 'Run tests', summary: restAfterSub };
    return { label: `Run ${sub || bin}`, summary: restAfterSub || rest };
  }

  if (bin === 'go') {
    if (sub === 'test') return { label: 'Go test', summary: restAfterSub };
    if (sub === 'build') return { label: 'Go build', summary: restAfterSub };
    if (sub === 'run') return { label: 'Go run', summary: restAfterSub };
    if (sub === 'vet') return { label: 'Go vet', summary: restAfterSub };
    return { label: 'Go', summary: rest };
  }

  if (bin === 'cargo') {
    if (sub === 'test') return { label: 'Cargo test', summary: restAfterSub };
    if (sub === 'build') return { label: 'Cargo build', summary: restAfterSub };
    if (sub === 'check' || sub === 'clippy') return { label: 'Cargo check', summary: restAfterSub };
    return { label: 'Cargo', summary: rest };
  }

  if (bin === 'pytest' || bin === 'vitest' || bin === 'jest') {
    return { label: 'Run tests', summary: rest };
  }

  if (bin === 'rg' || bin === 'grep' || bin === 'ag' || bin === 'ack') {
    return { label: 'Search', summary: rest };
  }

  if (bin === 'find' || bin === 'fd') {
    return { label: 'Find files', summary: rest };
  }

  if (bin === 'ls' || bin === 'tree' || bin === 'eza' || bin === 'exa') {
    return { label: 'List files', summary: rest };
  }

  if (bin === 'cat' || bin === 'head' || bin === 'tail' || bin === 'bat' || bin === 'sed' || bin === 'nl') {
    return { label: 'Read', summary: rest };
  }

  if (bin === 'curl' || bin === 'wget' || bin === 'http') {
    return { label: 'HTTP request', summary: rest };
  }

  if (bin === 'docker' || bin === 'kubectl') {
    return { label: bin === 'docker' ? 'Docker' : 'Kubernetes', summary: rest };
  }

  if (bin === 'make' || bin === 'bazel' || bin === 'gradle' || bin === 'mvn') {
    return { label: 'Build', summary: rest || bin };
  }

  if (bin === 'mkdir' || bin === 'mv' || bin === 'cp' || bin === 'rm' || bin === 'touch') {
    const opMap: Record<string, string> = {
      mkdir: 'Make dir',
      mv: 'Move',
      cp: 'Copy',
      rm: 'Remove',
      touch: 'Touch',
    };
    return { label: opMap[bin], summary: rest };
  }

  if (bin === 'node' || bin === 'python' || bin === 'python3' || bin === 'ruby') {
    return { label: `Run ${bin}`, summary: rest };
  }

  return { label: 'Shell', summary: firstLine };
}

export function toolPair(tool: ToolCallRecord): { label: string; summary: string } {
  const inp = tool.input ?? {};
  const lower = tool.name.trim().toLowerCase();

  // 1. HTML render
  if (isHtmlRenderTool(tool.name, inp)) {
    const title = typeof inp.title === 'string' ? inp.title.trim() : '';
    return { label: 'Preview', summary: title };
  }

  // 2. Agent-control tool calls
  const agent = agentToolInput(tool.name, inp);
  if (agent) {
    const kindLabels: Record<typeof agent.kind, string> = {
      spawn: 'Spawn agent',
      write: 'Message agent',
      interrupt: 'Interrupt agent',
      stop: 'Stop agent',
      read: 'Read session',
      list: 'List sessions',
    };
    const label = kindLabels[agent.kind];
    if (agent.kind === 'spawn') {
      const parts = [agent.sessionName, agent.repo ? shortPath(agent.repo) : undefined].filter(Boolean);
      return { label, summary: parts.join(' · ') || agent.prompt?.slice(0, 72) || '' };
    }
    if (agent.kind === 'write') {
      const snippet = agent.message ? agent.message.replace(/\s+/g, ' ').slice(0, 64) : '';
      return {
        label,
        summary: agent.target && snippet ? `${agent.target}: ${snippet}` : agent.target || snippet,
      };
    }
    if (agent.kind === 'list') {
      return { label, summary: inp.supervised ? 'supervised' : '' };
    }
    return { label, summary: agent.target ?? agent.description?.slice(0, 64) ?? '' };
  }

  // 3. Shell / bash commands
  if (lower === 'bash' || lower === 'run_command' || lower === 'shell') {
    const cmd =
      typeof inp.command === 'string'
        ? inp.command
        : typeof inp.cmd === 'string'
          ? inp.cmd
          : '';
    if (cmd) return bashPair(cmd);
    return { label: 'Shell', summary: '' };
  }

  // 4. File & search tools
  if (lower in BASE_LABELS) {
    const label = BASE_LABELS[lower];
    if (typeof inp.path === 'string') return { label, summary: shortPath(inp.path) };
    if (typeof inp.file_path === 'string') return { label, summary: shortPath(inp.file_path) };
    if (typeof inp.query === 'string') return { label, summary: inp.query };
    if (typeof inp.pattern === 'string') return { label, summary: inp.pattern };
  }

  // 5. MCP tool identity
  const ident = mcpIdentity(tool.name, inp);
  if (ident) {
    const label = `${ident.serverLabel} · ${ident.toolLabel}`;
    const summary =
      (typeof inp.url === 'string' && inp.url) ||
      (typeof inp.slug === 'string' && inp.slug) ||
      (typeof inp.query === 'string' && inp.query) ||
      (typeof inp.path === 'string' && shortPath(inp.path)) ||
      (typeof inp.title === 'string' && inp.title) ||
      (() => {
        const firstVal = Object.values(inp).find((v) => typeof v === 'string' && v.trim());
        return typeof firstVal === 'string' ? firstVal.trim().slice(0, 80) : '';
      })();
    return { label, summary };
  }

  // 6. Fallback
  const fallbackLabel = tool.name.replace(/[_-]+/g, ' ').trim();
  const label = fallbackLabel
    ? fallbackLabel.charAt(0).toUpperCase() + fallbackLabel.slice(1)
    : tool.name;
  const firstVal = Object.values(inp).find((v) => typeof v === 'string' && v.trim());
  const summary = typeof firstVal === 'string' ? firstVal.trim().slice(0, 90) : '';
  return { label, summary };
}

export function toolLabel(name: string, input?: Record<string, unknown>): string {
  return toolPair({ id: '', name, input: input ?? {}, status: 'done' }).label;
}

export function toolSummary(tool: ToolCallRecord): string {
  return toolPair(tool).summary;
}
