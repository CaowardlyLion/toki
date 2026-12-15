import { describe, expect, it } from 'vitest';
import { parseBulletinBlock, bulletinProblem, formatBulletinBlock } from '../shared/bulletins.ts';
import { parseQuestionBlock, splitQuestionMessage, formatQuestionGroupAnswer } from '../shared/questions.ts';
import { parsePrUrl, parseBdocUrl, parseFileLocation, extractFileLocations, stripForEricMarker } from '../shared/links.ts';
import { parseCodeHash, codeHash, languageForPath } from '../shared/code.ts';
import { isNativePi } from '../shared/sessionControls.ts';
import { mcpIdentity, agentToolInput, isHtmlRenderTool } from '../shared/toolCalls.ts';
import { createInitialState } from './mockData.ts';
import { groupChat, joinToolRuns } from './chatItems.ts';
import { findMatchesInLines, segmentLine, applyVimMotion, createVimCursorState, fuzzyMatchPath } from './codeView.ts';
import { captureNotificationState, detectNotificationEvents, DEFAULT_NOTIFICATION_PREFS } from './notifications.ts';
import { filterAndGroupSessions, canArchiveAgent, rowActionFor } from './components/sidebarGroups.ts';
import { toolPair } from './toolLabels.ts';
import { ICON_NAMES, badgeFor } from './components/icons.tsx';
import type { TranscriptMessage } from '../shared/types.ts';

describe('Phase 1 — Shared Contracts & Parsers', () => {
  it('parses code hashes safely and rejects #codefoo / malformed URI / non-positive lines', () => {
    expect(parseCodeHash('#codefoo')).toBeNull();
    expect(parseCodeHash('')).toBeNull();
    expect(parseCodeHash('#code/%E0%A4%A')).toBeNull();
    expect(parseCodeHash('#code')).toEqual({ active: true });
    expect(parseCodeHash('#code/agent-console/src/App.tsx:L42')).toEqual({
      active: true,
      root: 'agent-console',
      repoId: 'agent-console',
      path: 'src/App.tsx',
      line: 42,
    });
    expect(codeHash('agent-console', 'src/App.tsx', 0)).toBe('#code/agent-console/src/App.tsx');
    expect(codeHash('agent-console', 'src/App.tsx', -5)).toBe('#code/agent-console/src/App.tsx');
    expect(codeHash('agent-console', 'src/App.tsx', 18)).toBe('#code/agent-console/src/App.tsx:L18');
    expect(languageForPath('foo/Dockerfile')).toBe('docker');
    expect(languageForPath('foo/Bar.kt')).toBe('kotlin');
    expect(languageForPath('foo/schema.proto')).toBe('proto');
  });

  it('parses PR URLs, bdocs URLs, relative/extensionless file locations, and strips for-eric', () => {
    expect(parsePrUrl('http://www.github.com/org/repo/pull/42')).toMatchObject({
      host: 'github.com',
      owner: 'org',
      repo: 'repo',
      number: 42,
    });
    expect(parsePrUrl('https://github.com/org/repo/pull/0')).toBeNull();
    expect(parseBdocUrl('https://bdocs.cbhq.net/d/my-doc/v/123456')?.version).toBe(123456);
    expect(parseFileLocation('src/App.tsx:42-50')).toEqual({ path: 'src/App.tsx', line: 42, endLine: 50 });
    expect(parseFileLocation('src/App.tsx:50-42')).toBeNull();
    expect(parseFileLocation('Makefile')).toEqual({ path: 'Makefile' });
    expect(extractFileLocations('Check src/App.tsx:42 and package.json and /Users/a/b.go#L10-L12').length).toBe(3);
    expect(stripForEricMarker('for-eric\nHello\n~~~\nfor-eric\n~~~')).toEqual({
      text: 'Hello\n~~~\nfor-eric\n~~~',
      hasForEric: true,
    });
  });

  it('parses bulletins case-insensitively without blank separator and validates via bulletinProblem', () => {
    const parsed = parseBulletinBlock(
      'ID: rollout-1\nTITLE: Rollout Status\nSTATE: needs-eric\nLINKS: https://github.com/a/b/pull/1 https://bdocs.cbhq.net/d/foo\nBody starts immediately.',
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.title).toBe('Rollout Status');
    expect(parsed!.state).toBe('needs-eric');
    expect(parsed!.links.length).toBe(2);
    expect(parsed!.body).toBe('Body starts immediately.');
    expect(bulletinProblem(parsed!)).toBeNull();
    expect(formatBulletinBlock(parsed!)).toContain('title: Rollout Status');
  });

  it('parses questions with * options, duplicate recommended demotion, tilde fences, and formatting', () => {
    const q = parseQuestionBlock(
      'question: Pick one\ncontext: Line 1\n  Line 2\n* Option A (recommended)\n* Option B (recommended)',
    );
    expect(q).not.toBeNull();
    expect(q!.options.filter((o) => o.recommended).length).toBe(1);
    const split = splitQuestionMessage('Intro\n~~~question\nquestion: Test?\n- Yes\n- No\n~~~\nOutro');
    expect(split.filter((s) => s.type === 'question').length).toBe(1);
    const singleOpt = splitQuestionMessage('~~~question\nquestion: Invalid?\n- Only one\n~~~');
    expect(singleOpt.filter((s) => s.type === 'question').length).toBe(0);
    expect(
      formatQuestionGroupAnswer([
        { question: { id: 'k1', question: 'Pick?' }, option: 'Yes' },
      ]),
    ).toContain('Yes');
  });

  it('accepts null/undefined in isNativePi and parses MCP/agent/html_render tool calls', () => {
    expect(isNativePi(null)).toBe(false);
    expect(isNativePi(undefined)).toBe(false);
    expect(mcpIdentity('mcp__github__get_pr')?.server).toBe('github');
    expect(agentToolInput('mux_write_to_session', { session: 'abc12345', message: 'hi' })?.sessionId).toBe('abc12345');
    expect(isHtmlRenderTool('html_render')).toBe(true);
    expect(toolPair({ id: '1', name: 'bash', input: { command: 'go test ./...' }, status: 'done' }).label).toContain('test');
  });
});

describe('Phase 2 & 3 — Icons, Badges, and Sidebar Grouping', () => {
  it('exports the exact 32 ICON_NAMES in order and deterministic badgeFor', () => {
    expect(ICON_NAMES).toEqual([
      'comment', 'search', 'plus', 'close', 'list', 'board', 'chevron', 'expand',
      'copy', 'check', 'bell', 'archive', 'trash', 'restore', 'attach', 'skills',
      'send', 'reply', 'supervised', 'eyeoff', 'working', 'needs', 'approval',
      'idle', 'done', 'error', 'question', 'bulletin', 'project', 'pr', 'worker', 'manager',
    ]);
    expect(badgeFor('mgr', true)).toEqual({ color: 'indigo', hour: 1 });
  });

  it('groups manager at top unlabeled, Needs you, Workers, and blocks archiving working sessions', () => {
    const state = createInitialState();
    const groups = filterAndGroupSessions(state.sessions, 'all', '');
    expect(groups[0].key).toBe('manager');
    expect(groups[0].label).toBe('');
    expect(groups[1].key).toBe('needs');
    expect(groups[2].key).toBe('workers');
    const working = state.sessions.find((s) => s.state === 'working')!;
    expect(canArchiveAgent(working)).toBe(false);
    expect(rowActionFor(working)).toBeNull();
  });
});

describe('Phase 4 — Chat Tool-Run Joining & Console Ordering', () => {
  it('joins consecutive assistant toolUse turns and flushes console updates before human messages', () => {
    const msgs: TranscriptMessage[] = [
      { id: 'u1', role: 'user', kind: 'console', text: '[Console] **Worker** (a1b2c3d4) done', at: '2026-12-15T10:00:00Z' },
      { id: 'h1', role: 'user', kind: 'normal', text: 'Next question', at: '2026-12-15T10:01:00Z' },
      {
        id: 'a1',
        role: 'assistant',
        text: '',
        thinking: 'Checking',
        tools: [{ id: 't1', name: 'read_file', input: { path: 'src/App.tsx' }, output: 'ok', status: 'done' }],
        stopReason: 'toolUse',
        at: '2026-12-15T10:01:05Z',
      },
      {
        id: 'a2',
        role: 'assistant',
        text: 'Final summary without explicit stopReason',
        at: '2026-12-15T10:01:10Z',
      },
      { id: 'h2', role: 'user', kind: 'normal', text: 'Thanks', at: '2026-12-15T10:02:00Z' },
    ];
    const items = joinToolRuns(groupChat(msgs, true), { hasLiveStreamText: false });
    const consoleIdx = items.findIndex((i) => i.kind === 'update');
    const humanIdx = items.findIndex((i) => i.kind === 'message' && i.message.id === 'h1');
    expect(consoleIdx).toBeGreaterThanOrEqual(0);
    expect(consoleIdx).toBeLessThan(humanIdx);
    const run = items.find((i) => i.kind === 'tool-run');
    expect(run && run.kind === 'tool-run' ? run.finalNarration : '').toBe('Final summary without explicit stopReason');
  });
});

describe('Phase 6 — CodeView Search, Vim Motion, Fuzzy Match, and Notifications', () => {
  it('supports smart-case/regex search, line segmentation, cross-line Vim motion, and fuzzy matching', () => {
    const lines = ['const alpha = 1;', 'return alpha + BETA;'];
    const { matches } = findMatchesInLines(lines, 'alpha', { regex: false });
    expect(matches.length).toBe(2);
    const segs = segmentLine(lines[0], [{ start: 6, end: 11, active: true }], 6);
    expect(segs.some((s) => s.cursor && s.activeMatch)).toBe(true);
    let cursor = createVimCursorState();
    const moved = applyVimMotion(lines, cursor, { key: 'w', visibleLines: 20 });
    expect(moved.state.col).toBeGreaterThan(0);
    expect(fuzzyMatchPath('src/components/BdocsPanel.tsx', 'bpanel').matched).toBe(true);
  });

  it('defaults notifications off/silent, fires manager reply at end of turn, and catches brand-new bulletins', () => {
    expect(DEFAULT_NOTIFICATION_PREFS.enabled).toBe(false);
    expect(DEFAULT_NOTIFICATION_PREFS.sound).toBe(false);
    expect(DEFAULT_NOTIFICATION_PREFS.bulletinUpdate).toBe(false);
    const s1 = createInitialState();
    s1.sessions = s1.sessions.map((s) => (s.isManager ? { ...s, state: 'working' } : s));
    const tracker1 = captureNotificationState(s1);
    const s2 = structuredClone(s1);
    s2.sessions = s2.sessions.map((s) => (s.isManager ? { ...s, state: 'idle' } : s));
    s2.transcripts[s2.managerId].push({
      id: 'new-reply',
      role: 'assistant',
      text: 'All checks green.',
      at: new Date().toISOString(),
    });
    s2.bulletins.push({
      id: 'bul-brand-new',
      title: 'Brand New Bulletin',
      state: 'needs-eric',
      status: 'active',
      summary: 'Fresh update',
      links: [],
      updates: [],
      updatedAt: new Date().toISOString(),
    });
    const { events } = detectNotificationEvents(tracker1, s2, {
      ...DEFAULT_NOTIFICATION_PREFS,
      enabled: true,
      bulletinUpdate: true,
    });
    expect(events.some((e) => e.kind === 'managerReply')).toBe(true);
    expect(events.some((e) => e.kind === 'bulletinUpdate')).toBe(true);
  });
});
