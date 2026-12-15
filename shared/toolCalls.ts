export interface McpIdentity {
  server: string;
  tool: string;
  serverLabel: string;
  toolLabel: string;
  rawName: string;
}

export type AgentControlKind = 'spawn' | 'write' | 'interrupt' | 'stop' | 'read' | 'list';

export interface AgentToolInput {
  kind: AgentControlKind;
  toolName: string;
  sessionId?: string;
  sessionName?: string;
  target?: string;
  prompt?: string;
  message?: string;
  description?: string;
  repo?: string;
  model?: string;
  agent?: string;
}

export interface HtmlRenderInput {
  html: string;
  title?: string;
}

const SERVER_LABELS: Record<string, string> = {
  toshi: 'Toshi',
  mux: 'Toshi',
  github: 'GitHub',
  gh: 'GitHub',
  bdocs: 'bdocs',
  slack: 'Slack',
  calendar: 'Calendar',
  gcal: 'Calendar',
  jira: 'Jira',
  linear: 'Linear',
  datadog: 'Datadog',
  buildkite: 'Buildkite',
  postgres: 'Postgres',
  pg: 'Postgres',
  snowflake: 'Snowflake',
  notion: 'Notion',
  figma: 'Figma',
};

const PREFIX_SERVERS: Array<[string, string]> = [
  ['mux_', 'toshi'],
  ['toshi_', 'toshi'],
  ['gh_', 'github'],
  ['github_', 'github'],
  ['bdocs_', 'bdocs'],
  ['slack_', 'slack'],
  ['gcal_', 'calendar'],
  ['calendar_', 'calendar'],
  ['jira_', 'jira'],
  ['linear_', 'linear'],
  ['datadog_', 'datadog'],
  ['buildkite_', 'buildkite'],
];

const AGENT_CONTROL_MAP: Record<string, AgentControlKind> = {
  mux_spawn_session: 'spawn',
  spawn_session: 'spawn',
  create_session: 'spawn',
  mux_write_to_session: 'write',
  write_to_session: 'write',
  send_to_session: 'write',
  mux_interrupt_session: 'interrupt',
  interrupt_session: 'interrupt',
  mux_stop_session: 'stop',
  stop_session: 'stop',
  close_session: 'stop',
  kill_session: 'stop',
  mux_read_session: 'read',
  mux_get_session: 'read',
  read_session: 'read',
  get_session_output: 'read',
  mux_list_sessions: 'list',
  list_sessions: 'list',
};

const MUTATING_AGENT_KINDS = new Set<AgentControlKind>(['spawn', 'write', 'interrupt', 'stop']);

function humanizeToken(raw: string): string {
  return raw
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatServerLabel(server: string): string {
  const key = server.toLowerCase();
  if (key in SERVER_LABELS) return SERVER_LABELS[key];
  const words = humanizeToken(server).split(' ').filter(Boolean);
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || server;
}

function formatToolLabel(tool: string): string {
  const spaced = humanizeToken(tool);
  if (!spaced) return tool;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function readString(input: Record<string, unknown> | null | undefined, keys: string[]): string | undefined {
  if (!input) return undefined;
  for (const key of keys) {
    const val = input[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return undefined;
}

/**
 * Parse Pi/Claude MCP tool names (such as `mcp__server__tool`, `server:tool`,
 * `mcp` wrapper calls, or known service prefixes like `mux_*` / `gh_*`) into
 * normalized server and tool metadata.
 */
export function mcpIdentity(
  toolName: string,
  input?: Record<string, unknown> | null,
): McpIdentity | null {
  const trimmed = toolName.trim();
  if (!trimmed) return null;

  // 1. Generic `mcp` meta-tool with explicit server/tool input
  if (trimmed === 'mcp' && input) {
    const server = readString(input, ['server', 'server_name', 'serverName']);
    const tool = readString(input, ['tool', 'tool_name', 'toolName', 'name']);
    if (server && tool) {
      return {
        server: server.toLowerCase(),
        tool,
        serverLabel: formatServerLabel(server),
        toolLabel: formatToolLabel(tool),
        rawName: trimmed,
      };
    }
  }

  // 2. Standard `mcp__<server>__<tool>` convention
  const dunder = /^mcp__([^_]+(?:_[^_]+)*)__(.+)$/i.exec(trimmed);
  if (dunder) {
    const server = dunder[1].toLowerCase();
    const tool = dunder[2];
    return {
      server,
      tool,
      serverLabel: formatServerLabel(server),
      toolLabel: formatToolLabel(tool),
      rawName: trimmed,
    };
  }

  // 3. Colon or slash namespaced `server:tool` / `server/tool`
  const sepMatch = /^([a-zA-Z][a-zA-Z0-9_-]*)[:/]([a-zA-Z0-9_.-]+)$/.exec(trimmed);
  if (sepMatch) {
    const server = sepMatch[1].toLowerCase();
    const tool = sepMatch[2];
    return {
      server,
      tool,
      serverLabel: formatServerLabel(server),
      toolLabel: formatToolLabel(tool),
      rawName: trimmed,
    };
  }

  // 4. Known Pi/Toshi service prefixes
  const lower = trimmed.toLowerCase();
  for (const [prefix, server] of PREFIX_SERVERS) {
    if (lower.startsWith(prefix) && trimmed.length > prefix.length) {
      const tool = trimmed.slice(prefix.length);
      return {
        server,
        tool,
        serverLabel: formatServerLabel(server),
        toolLabel: formatToolLabel(tool),
        rawName: trimmed,
      };
    }
  }

  return null;
}

function normalizedBaseToolName(toolName: string, input?: Record<string, unknown> | null): string {
  const lower = toolName.trim().toLowerCase();
  if (lower in AGENT_CONTROL_MAP) return lower;
  const ident = mcpIdentity(toolName, input);
  if (ident) {
    const toolLower = ident.tool.toLowerCase();
    if (toolLower in AGENT_CONTROL_MAP) return toolLower;
    const prefixed = `mux_${toolLower}`;
    if (prefixed in AGENT_CONTROL_MAP) return prefixed;
  }
  return lower;
}

/**
 * Extract structured target/prompt/message metadata from agent-control tool calls
 * such as `mux_spawn_session`, `mux_write_to_session`, `mux_interrupt_session`,
 * and `mux_stop_session`.
 */
export function agentToolInput(
  toolName: string,
  input?: Record<string, unknown> | null,
): AgentToolInput | null {
  const baseName = normalizedBaseToolName(toolName, input);
  const kind = AGENT_CONTROL_MAP[baseName];
  if (!kind) return null;

  const sessionId = readString(input, ['session_id', 'sessionId', 'session', 'target_session', 'id']);
  const sessionName = readString(input, ['name', 'session_name', 'sessionName', 'title']);
  const prompt = readString(input, ['prompt', 'initial_prompt', 'initialPrompt', 'task']);
  const message = readString(input, ['message', 'text', 'input', 'content']);
  const description = readString(input, ['description', 'summary', 'reason']) ?? prompt ?? message;
  const repo = readString(input, ['repo', 'cwd', 'directory', 'workdir', 'path']);
  const model = readString(input, ['model']);
  const agent = readString(input, ['agent', 'provider']);

  return {
    kind,
    toolName: toolName.trim(),
    sessionId,
    sessionName,
    target: sessionName ?? sessionId,
    prompt,
    message,
    description,
    repo,
    model,
    agent,
  };
}

/**
 * Returns true for mutating agent-control tool calls (spawn, write, interrupt, stop)
 * that should remain prominent rather than folding into generic tool runs.
 */
export function isAgentControlTool(
  toolName: string,
  input?: Record<string, unknown> | null,
): boolean {
  const parsed = agentToolInput(toolName, input);
  return parsed !== null && MUTATING_AGENT_KINDS.has(parsed.kind);
}

/**
 * Returns true if the tool call invokes `html_render` (directly or via MCP).
 */
export function isHtmlRenderTool(
  toolName: string,
  input?: Record<string, unknown> | null,
): boolean {
  const lower = toolName.trim().toLowerCase();
  if (lower === 'html_render' || lower === 'render_html') return true;
  const ident = mcpIdentity(toolName, input);
  if (!ident) return false;
  const toolLower = ident.tool.toLowerCase();
  return toolLower === 'html_render' || toolLower === 'render_html';
}

export function htmlRenderInput(
  toolName: string,
  input?: Record<string, unknown> | null,
): HtmlRenderInput | null {
  if (!isHtmlRenderTool(toolName, input)) return null;
  const html = readString(input, ['html', 'markup', 'content', 'body']);
  if (!html) return null;
  const title = readString(input, ['title', 'label', 'heading']);
  return { html, title };
}
