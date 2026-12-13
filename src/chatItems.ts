import type { TranscriptMessage } from '../shared/types.ts';
import { stripForEricMarker } from '../shared/links.ts';
import { AGENT_CONTROL_TOOLS } from './toolLabels.ts';

export type FoldableChatItem =
  | { kind: 'message'; message: TranscriptMessage; foldable: boolean }
  | { kind: 'update'; message: TranscriptMessage; workerName?: string };

export type ChatItem =
  | { kind: 'compaction'; id: string; at: string }
  | { kind: 'message'; message: TranscriptMessage; foldable: boolean }
  | { kind: 'update'; message: TranscriptMessage; workerName?: string }
  | { kind: 'answer'; message: TranscriptMessage }
  | {
      kind: 'run';
      id: string;
      items: Array<FoldableChatItem>;
      firstAt: string;
      lastAt: string;
      failCount: number;
      preview: string;
    };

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

export function messageHasSpecialBlock(m: TranscriptMessage): boolean {
  if (m.htmlRender) return true;
  if (m.tools?.some((t) => t.name === 'html_render' || AGENT_CONTROL_TOOLS.has(t.name))) {
    return true;
  }
  if (/^`{3,}\s*(question|bulletin)\b/m.test(m.text)) return true;
  if (stripForEricMarker(m.text).hasForEric) return true;
  return false;
}

export function groupChat(messages: TranscriptMessage[], foldUpdates: boolean): ChatItem[] {
  const classified: ChatItem[] = [];

  if (!foldUpdates) {
    for (const m of messages) {
      if (m.kind === 'compaction') {
        classified.push({ kind: 'compaction', id: m.id, at: m.at });
        continue;
      }
      if (m.kind === 'answer') {
        classified.push({ kind: 'answer', message: m });
        continue;
      }
      if (isConsoleUpdate(m)) {
        classified.push({
          kind: 'update',
          message: m,
          workerName: extractConsoleWorker(m.text),
        });
        continue;
      }
      classified.push({ kind: 'message', message: m, foldable: false });
    }
    return classified;
  }

  // Section 4.1(2): Hold console updates and agent-originated user messages until
  // the next assistant message, rendering them immediately before that reply.
  const held: FoldableChatItem[] = [];
  const flushHeld = () => {
    if (held.length === 0) return;
    classified.push(...held);
    held.length = 0;
  };

  for (const m of messages) {
    if (m.kind === 'compaction') {
      flushHeld();
      classified.push({ kind: 'compaction', id: m.id, at: m.at });
      continue;
    }
    if (m.kind === 'answer') {
      classified.push({ kind: 'answer', message: m });
      continue;
    }
    if (isConsoleUpdate(m)) {
      held.push({
        kind: 'update',
        message: m,
        workerName: extractConsoleWorker(m.text) ?? m.author,
      });
      continue;
    }
    if (isAgentOriginMessage(m)) {
      held.push({
        kind: 'message',
        message: m,
        foldable: true,
      });
      continue;
    }
    if (m.role === 'assistant') {
      flushHeld();
      const isFoldable = Boolean(m.collapsed) && !m.failed && !messageHasSpecialBlock(m);
      classified.push({ kind: 'message', message: m, foldable: isFoldable });
      continue;
    }

    // Normal human user message passes through while console/agent updates stay held
    classified.push({ kind: 'message', message: m, foldable: false });
  }

  // Flush any trailing held updates at the end of the transcript
  flushHeld();

  // Group consecutive foldable rows (updates + foldable messages) into collapsible runs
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

export function groupRuns(items: ChatItem[]): ChatItem[] {
  const out: ChatItem[] = [];
  let buf: FoldableChatItem[] = [];

  const flush = () => {
    if (buf.length === 0) return;
    if (buf.length === 1) {
      out.push(buf[0]);
    } else {
      const failCount = buf.filter((x) => x.message.failed).length;
      const last = buf[buf.length - 1];
      out.push({
        kind: 'run',
        id: `run-${buf[0].message.id}-${last.message.id}`,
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
