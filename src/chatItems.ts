import type {
  ToolCallRecord,
  TranscriptBlock,
  TranscriptMessage,
} from '../shared/types.ts';
import { stripForEricMarker } from '../shared/links.ts';
import { isAgentControlTool, isHtmlRenderTool } from '../shared/toolCalls.ts';

export type FoldableChatItem =
  | { kind: 'message'; message: TranscriptMessage; key: string; foldable: boolean }
  | { kind: 'update'; message: TranscriptMessage; key: string; workerName?: string };

export interface JoinedToolRunItem {
  kind: 'tool-run';
  id: string;
  key: string;
  messages: TranscriptMessage[];
  thinking: string[];
  tools: ToolCallRecord[];
  /** Optional final assistant message whose text is the final reply (or preserved narration) */
  replyMessage?: TranscriptMessage;
  /** Preserved nonblank narration text when trailing block is a tool run with >=1 tool call */
  finalNarration?: string;
  /** Whether the reply is a true final reply eligible for ThreadFind `.final-reply` */
  isFinalReply: boolean;
  project?: string;
  firstAt: string;
  lastAt: string;
}

export type BasicChatItem =
  | { kind: 'compaction'; id: string; key: string; at: string }
  | { kind: 'message'; message: TranscriptMessage; key: string; foldable: boolean }
  | { kind: 'update'; message: TranscriptMessage; key: string; workerName?: string }
  | { kind: 'answer'; message: TranscriptMessage; key: string }
  | {
      kind: 'run';
      id: string;
      key: string;
      items: Array<FoldableChatItem>;
      firstAt: string;
      lastAt: string;
      failCount: number;
      preview: string;
    };

export type ChatItem = BasicChatItem | JoinedToolRunItem;

export function messageKey(m: TranscriptMessage, index: number): string {
  return m.id ?? `msg-${index}-${m.at}`;
}

export function extractConsoleWorker(text: string): string | undefined {
  const m = /\*\*([^*]+)\*\*\s*\(/.exec(text);
  if (m) return m[1].trim();
  const bare = /^\[Console\]\s+([^(\n]+?)\s*\([0-9a-f]{8}\b/i.exec(text);
  return bare ? bare[1].trim() : undefined;
}

export function extractConsoleSessionId(text: string): string | undefined {
  const m = /\(([0-9a-f]{8}(?:-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?)\)/i.exec(text);
  return m ? m[1] : undefined;
}

export function isConsoleUpdate(m: TranscriptMessage): boolean {
  if (m.role !== 'user') return false;
  if (m.kind !== 'console') return false;
  if (!m.text.startsWith('[Console]')) return false;
  if (m.text.includes('now uses this session as')) return false;
  return true;
}

export function isAgentOriginMessage(m: TranscriptMessage): boolean {
  return m.role === 'user' && m.kind === 'agent';
}

const QUESTION_OR_BULLETIN_FENCE_RE = /^(?:`{3,}|~{3,})\s*(?:question|bulletin)\b/m;

export function messageBlocks(m: TranscriptMessage): TranscriptBlock[] {
  if (m.blocks && m.blocks.length > 0) return m.blocks;
  const out: TranscriptBlock[] = [];
  if (m.thinking && m.thinking.trim()) {
    out.push({ type: 'thinking', thinking: m.thinking });
  }
  if (m.tools && m.tools.length > 0) {
    for (const tool of m.tools) {
      out.push({ type: 'tool', tool });
    }
  }
  if (m.text && m.text.trim()) {
    out.push({ type: 'text', text: m.text });
  }
  return out;
}

export function messageTools(m: TranscriptMessage): ToolCallRecord[] {
  if (m.blocks && m.blocks.length > 0) {
    const out: ToolCallRecord[] = [];
    for (const b of m.blocks) {
      if (b.type === 'tool') out.push(b.tool);
    }
    return out;
  }
  return m.tools ?? [];
}

export function messageThinking(m: TranscriptMessage): string[] {
  if (m.blocks && m.blocks.length > 0) {
    const out: string[] = [];
    for (const b of m.blocks) {
      if (b.type === 'thinking' && b.thinking.trim()) out.push(b.thinking);
    }
    return out;
  }
  return m.thinking && m.thinking.trim() ? [m.thinking] : [];
}

export function hasSpecialUnfoldableTool(m: TranscriptMessage): boolean {
  if (m.htmlRender) return true;
  const tools = messageTools(m);
  return tools.some(
    (t) =>
      isHtmlRenderTool(t.name, t.input) ||
      isAgentControlTool(t.name, t.input) ||
      t.status === 'error' ||
      Boolean(t.isError),
  );
}

export function messageHasSpecialBlock(m: TranscriptMessage): boolean {
  if (m.failed) return true;
  if (hasSpecialUnfoldableTool(m)) return true;
  if (QUESTION_OR_BULLETIN_FENCE_RE.test(m.text)) return true;
  if (stripForEricMarker(m.text).hasForEric) return true;
  return false;
}

function isTurnComplete(m: TranscriptMessage): boolean {
  const sr = (m.stopReason ?? '').trim();
  return sr !== '' && sr !== 'toolUse';
}

function isEligibleForToolJoin(m: TranscriptMessage): boolean {
  if (m.role !== 'assistant') return false;
  if (m.failed) return false;
  if (hasSpecialUnfoldableTool(m)) return false;
  if (QUESTION_OR_BULLETIN_FENCE_RE.test(m.text)) return false;
  return true;
}

/**
 * Merges consecutive eligible assistant thinking and tool blocks across consecutive assistant
 * messages into unified `tool-run` items:
 * - Splits on non-assistant rows, project-tag changes, or completed turns where `stopReason`
 *   is nonempty and not `'toolUse'`.
 * - Never folds `html_render`, agent-control calls, backtick or tilde `question`/`bulletin`
 *   fences, or errors.
 * - When `hasLiveStreamText` is false and the trailing item belongs to an eligible tool run
 *   containing at least one tool call, keeps the last nonblank text block visible as final narration.
 */
export function joinToolRuns(
  items: ChatItem[],
  options?: { hasLiveStreamText?: boolean },
): ChatItem[] {
  const hasLiveStreamText = Boolean(options?.hasLiveStreamText);
  const out: ChatItem[] = [];

  interface RunBuf {
    messages: TranscriptMessage[];
    keys: string[];
    thinking: string[];
    tools: ToolCallRecord[];
    project?: string;
    lastNonblankText?: string;
    lastNonblankMessage?: TranscriptMessage;
  }

  let buf: RunBuf | null = null;

  const flushBuf = (replyMessage?: TranscriptMessage, isTrailing = false) => {
    if (!buf) return;

    const allMessages = replyMessage ? [...buf.messages, replyMessage] : buf.messages;
    const allThinking = [...buf.thinking];
    const allTools = [...buf.tools];

    if (replyMessage) {
      allThinking.push(...messageThinking(replyMessage));
      allTools.push(...messageTools(replyMessage));
    }

    const firstMsg = allMessages[0];
    const lastMsg = allMessages[allMessages.length - 1];
    const firstKey = buf.keys[0];
    const lastKey = replyMessage ? (replyMessage.id ?? `${firstKey}-reply`) : buf.keys[buf.keys.length - 1];

    // If there's only a single message with no merged predecessors and no tool-only run to combine,
    // emit as a plain message item unless multiple messages were joined or it's a trailing tool run.
    if (allMessages.length === 1 && replyMessage) {
      out.push({
        kind: 'message',
        message: replyMessage,
        key: firstKey,
        foldable: false,
      });
      buf = null;
      return;
    }

    let finalNarration: string | undefined;
    let resolvedReply = replyMessage;

    if (!resolvedReply && allTools.length > 0 && buf.lastNonblankText) {
      const lastMsg = buf.messages[buf.messages.length - 1];
      const lastIsTextOnly =
        lastMsg && messageTools(lastMsg).length === 0 && messageThinking(lastMsg).length === 0;
      if ((isTrailing && !hasLiveStreamText) || lastIsTextOnly) {
        finalNarration = buf.lastNonblankText;
        resolvedReply = buf.lastNonblankMessage;
      }
    }

    out.push({
      kind: 'tool-run',
      id: `trun-${firstKey}-${lastKey}`,
      key: `trun-${firstKey}-${lastKey}`,
      messages: allMessages,
      thinking: allThinking,
      tools: allTools,
      replyMessage: resolvedReply,
      finalNarration,
      isFinalReply: Boolean(replyMessage) || Boolean(finalNarration),
      project: buf.project ?? replyMessage?.project,
      firstAt: firstMsg.at,
      lastAt: lastMsg.at,
    });

    buf = null;
  };

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const isAssistantMsg =
      item.kind === 'message' && !item.foldable && item.message.role === 'assistant';

    if (!isAssistantMsg) {
      flushBuf(undefined, false);
      out.push(item);
      continue;
    }

    const m = item.message;

    // Split on project-tag change
    if (buf && (buf.project ?? '') !== (m.project ?? '')) {
      flushBuf(undefined, false);
    }

    // Never fold messages containing html_render, agent-control calls, question/bulletin fences, or errors
    if (!isEligibleForToolJoin(m)) {
      flushBuf(undefined, false);
      out.push(item);
      continue;
    }

    const complete = isTurnComplete(m);
    const thinking = messageThinking(m);
    const tools = messageTools(m);
    const cleanedText = stripForEricMarker(m.text).text.trim();

    if (complete) {
      // Completed assistant turn: absorb any preceding tool-use turns into this reply and split after!
      if (buf) {
        flushBuf(m, false);
      } else {
        out.push(item);
      }
      continue;
    }

    // Intermediate / toolUse assistant turn (stopReason === 'toolUse' or empty)
    const hasWork = tools.length > 0 || thinking.length > 0;
    if (!hasWork && !buf) {
      out.push(item);
      continue;
    }

    if (!buf) {
      buf = {
        messages: [],
        keys: [],
        thinking: [],
        tools: [],
        project: m.project,
      };
    }

    buf.messages.push(m);
    buf.keys.push(item.key);
    buf.thinking.push(...thinking);
    buf.tools.push(...tools);
    if (cleanedText) {
      buf.lastNonblankText = cleanedText;
      buf.lastNonblankMessage = m;
    }
  }

  // Flush any trailing run at end of transcript
  flushBuf(undefined, true);
  return out;
}

export function groupChat(messages: TranscriptMessage[], foldUpdates: boolean): BasicChatItem[] {
  const classified: BasicChatItem[] = [];

  if (!foldUpdates) {
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      const key = messageKey(m, i);
      if (m.kind === 'compaction') {
        classified.push({ kind: 'compaction', id: key, key, at: m.at });
        continue;
      }
      if (m.kind === 'answer') {
        classified.push({ kind: 'answer', message: m, key });
        continue;
      }
      if (isConsoleUpdate(m)) {
        classified.push({
          kind: 'update',
          message: m,
          key,
          workerName: extractConsoleWorker(m.text),
        });
        continue;
      }
      classified.push({ kind: 'message', message: m, key, foldable: false });
    }
    return classified;
  }

  // Hold console updates and agent-originated user messages until the next assistant
  // message or human message so console updates never reorder AFTER a newer human message.
  const held: FoldableChatItem[] = [];
  const flushHeld = () => {
    if (held.length === 0) return;
    classified.push(...held);
    held.length = 0;
  };

  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    const key = messageKey(m, i);

    if (m.kind === 'compaction') {
      flushHeld();
      classified.push({ kind: 'compaction', id: key, key, at: m.at });
      continue;
    }
    if (m.kind === 'answer') {
      flushHeld();
      classified.push({ kind: 'answer', message: m, key });
      continue;
    }
    if (isConsoleUpdate(m)) {
      held.push({
        kind: 'update',
        message: m,
        key,
        workerName: extractConsoleWorker(m.text) ?? m.author,
      });
      continue;
    }
    if (isAgentOriginMessage(m)) {
      held.push({
        kind: 'message',
        message: m,
        key,
        foldable: true,
      });
      continue;
    }
    if (m.role === 'assistant') {
      flushHeld();
      const isFoldable = Boolean(m.collapsed) && !m.failed && !messageHasSpecialBlock(m);
      classified.push({ kind: 'message', message: m, key, foldable: isFoldable });
      continue;
    }

    // Flush held console updates BEFORE every human message so ordering never inverts
    flushHeld();
    classified.push({ kind: 'message', message: m, key, foldable: false });
  }

  // Flush any trailing held updates at the end of the transcript
  flushHeld();

  return groupRuns(classified);
}

function cleanConsolePreview(text: string, workerName?: string): string {
  let clean = text.replace(/^\[Console\]\s*/, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
  if (workerName) {
    const escaped = workerName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp(`^${escaped}\\s*(?:\\([^)]*\\))?\\s*[:—-]?\\s*`, 'i'), '');
  }
  return clean.slice(0, 120);
}

function previewText(item: FoldableChatItem): string {
  if (item.kind === 'update') {
    return cleanConsolePreview(item.message.text, item.workerName) || 'Console update';
  }
  const clean = stripForEricMarker(item.message.text).text.replace(/\s+/g, ' ').trim();
  return clean.slice(0, 120) || 'Collapsed manager step';
}

export function groupRuns(items: BasicChatItem[]): BasicChatItem[] {
  const out: BasicChatItem[] = [];
  let buf: FoldableChatItem[] = [];

  const flush = () => {
    if (buf.length === 0) return;
    if (buf.length === 1) {
      out.push(buf[0]);
    } else {
      const failCount = buf.filter((x) => x.message.failed).length;
      const last = buf[buf.length - 1];
      const runId = `run-${buf[0].key}-${last.key}`;
      out.push({
        kind: 'run',
        id: runId,
        key: runId,
        items: buf,
        firstAt: buf[0].message.at,
        lastAt: last.message.at,
        failCount,
        preview: previewText(last),
      });
    }
    buf = [];
  };

  for (const item of items) {
    if (item.kind === 'update' || (item.kind === 'message' && item.foldable)) {
      buf.push(item);
    } else {
      flush();
      out.push(item);
    }
  }
  flush();
  return out;
}

export function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatRelativeAge(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60_000) return 'now';
  const min = Math.floor(ms / 60_000);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
}
