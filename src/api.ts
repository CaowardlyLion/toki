import type {
  AgentView,
  BtwAnswer,
  ConsoleSettings,
  ConsoleState,
  PendingMessageView,
  PrView,
  SpawnSessionRequest,
  ToolCallRecord,
  TranscriptMessage,
} from '../shared/types.ts';
import { parsePrUrl } from '../shared/links.ts';
import { formatQuestionGroupAnswer } from '../shared/questions.ts';
import { createInitialState, EARLIER_MANAGER_MESSAGES } from './mockData.ts';

type Listener = (state: ConsoleState) => void;

export interface ToastItem {
  id: string;
  text: string;
  tone?: 'default' | 'warn' | 'error';
}

type ToastListener = (toast: ToastItem) => void;

function pendingKey(id: number | string): string {
  return String(id);
}

class DisconnectedTokiClient {
  private state: ConsoleState = createInitialState();
  private listeners = new Set<Listener>();
  private toastListeners = new Set<ToastListener>();
  private sweepListeners = new Set<(sessionId: string) => void>();
  private streamTimers = new Map<string, number[]>();
  private pendingMissingTimers = new Map<string, number>();
  private nextPendingId = 1;

  private syncPendingMissingTimers() {
    const activeIds = new Set(this.state.pending.map((p) => pendingKey(p.id)));

    // Clear timers for removed or no-longer-queued pending messages
    for (const [idKey, timerId] of this.pendingMissingTimers.entries()) {
      const item = this.state.pending.find((p) => pendingKey(p.id) === idKey);
      const sess = item ? this.state.sessions.find((s) => s.id === item.sessionId) : undefined;
      if (!activeIds.has(idKey) || !item || item.state !== 'queued' || !sess || sess.state !== 'idle') {
        window.clearTimeout(timerId);
        this.pendingMissingTimers.delete(idKey);
      }
    }

    // Start 30s idle timer for any queued message whose session is idle
    for (const item of this.state.pending) {
      if (item.state !== 'queued') continue;
      const sess = this.state.sessions.find((s) => s.id === item.sessionId);
      if (!sess || sess.state !== 'idle') continue;
      const idKey = pendingKey(item.id);
      if (this.pendingMissingTimers.has(idKey)) continue;

      const timerId = window.setTimeout(() => {
        this.pendingMissingTimers.delete(idKey);
        const curItem = this.state.pending.find((p) => pendingKey(p.id) === idKey);
        const curSess = curItem ? this.state.sessions.find((s) => s.id === curItem.sessionId) : undefined;
        if (!curItem || curItem.state !== 'queued' || !curSess || curSess.state !== 'idle') return;
        this.setState((prev) => ({
          ...prev,
          pending: prev.pending.map((p) =>
            pendingKey(p.id) === idKey && p.state === 'queued'
              ? { ...p, state: 'missing', status: 'missing' }
              : p,
          ),
        }));
      }, 30_000);
      this.pendingMissingTimers.set(idKey, timerId);
    }
  }

  getState(): ConsoleState {
    return this.state;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onToast(fn: ToastListener): () => void {
    this.toastListeners.add(fn);
    return () => this.toastListeners.delete(fn);
  }

  onRowSweep(fn: (sessionId: string) => void): () => void {
    this.sweepListeners.add(fn);
    return () => this.sweepListeners.delete(fn);
  }

  emitToast(text: string, tone: ToastItem['tone'] = 'default') {
    const item: ToastItem = { id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text, tone };
    for (const fn of this.toastListeners) fn(item);
  }

  private emitSweep(sessionId: string) {
    for (const fn of this.sweepListeners) fn(sessionId);
  }

  private setState(updater: (prev: ConsoleState) => ConsoleState) {
    this.state = updater(this.state);
    this.syncPendingMissingTimers();
    for (const fn of this.listeners) fn(this.state);
  }

  private clearTimers(sessionId: string) {
    const list = this.streamTimers.get(sessionId);
    if (list) {
      for (const t of list) window.clearTimeout(t);
      this.streamTimers.delete(sessionId);
    }
  }

  private pushTimer(sessionId: string, fn: () => void, ms: number) {
    const id = window.setTimeout(fn, ms);
    const list = this.streamTimers.get(sessionId) ?? [];
    list.push(id);
    this.streamTimers.set(sessionId, list);
  }

  // --- Messaging, Steering, Streaming, and Interrupt ---
  sendMessage(sessionId: string, text: string, images?: Array<{ name: string; url: string }>) {
    const trimmed = text.trim();
    if (!trimmed && (!images || images.length === 0)) return;

    const session = this.state.sessions.find((s) => s.id === sessionId);
    if (!session) return;

    // Intercept /btw in manager chat
    if (session.isManager && /^\/btw\s+/i.test(trimmed)) {
      if (images && images.length > 0) {
        this.emitToast('/btw does not support attachments', 'warn');
        return;
      }
      this.runBtw(trimmed.replace(/^\/btw\s+/i, '').trim());
      return;
    }

    // If session is currently working, queue into Steering card
    if (session.state === 'working') {
      const pending: PendingMessageView = {
        id: this.nextPendingId++,
        sessionId,
        text: trimmed,
        images,
        sentAt: new Date().toISOString(),
        state: 'queued',
        status: 'queued',
      };
      this.setState((prev) => ({
        ...prev,
        pending: [...prev.pending, pending],
      }));
      this.emitToast(`Queued steering message for ${session.name}`);
      return;
    }

    // Append user message and simulate realistic live stream response
    const userMsg: TranscriptMessage = {
      id: `m-${Date.now()}-u`,
      role: 'user',
      author: 'Eric',
      kind: 'normal',
      text: trimmed,
      images,
      at: new Date().toISOString(),
    };

    this.setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              state: 'working',
              lifecycle: 'working',
              done: false,
              stepText: 'Thinking through request…',
              updatedAt: new Date().toISOString(),
            }
          : s,
      ),
      transcripts: {
        ...prev.transcripts,
        [sessionId]: [...(prev.transcripts[sessionId] ?? []), userMsg],
      },
    }));

    this.simulateAssistantStream(sessionId, trimmed);
  }

  private simulateAssistantStream(sessionId: string, prompt: string) {
    this.clearTimers(sessionId);
    const session = this.state.sessions.find((s) => s.id === sessionId);
    const isManager = Boolean(session?.isManager);
    const lower = prompt.toLowerCase();

    // Special trigger: typing "compact" demonstrates live compaction UX
    if (lower.includes('compact')) {
      this.setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id === sessionId ? { ...s, compacting: true, stepText: 'Compacting context…' } : s,
        ),
      }));
      this.pushTimer(
        sessionId,
        () => {
          this.setState((prev) => ({
            ...prev,
            sessions: prev.sessions.map((s) =>
              s.id === sessionId
                ? { ...s, compacting: false, state: 'idle', lifecycle: 'idle', stepText: 'Context compacted' }
                : s,
            ),
            transcripts: {
              ...prev.transcripts,
              [sessionId]: [
                ...(prev.transcripts[sessionId] ?? []),
                {
                  id: `m-cmp-${Date.now()}`,
                  role: 'assistant',
                  kind: 'compaction',
                  text: 'Context compacted',
                  at: new Date().toISOString(),
                },
              ],
            },
          }));
          this.emitToast('Context compacted');
        },
        2200,
      );
      return;
    }

    const tool: ToolCallRecord = {
      id: `tc-${Date.now()}`,
      name: isManager ? 'mux_list_sessions' : 'grep',
      input: isManager ? { supervised: true } : { query: prompt.slice(0, 32) },
      status: 'running',
      startedAt: new Date().toISOString(),
    };

    const fullReply = isManager
      ? `for-eric
Got it — here is a simulated manager response in disconnected preview mode for: *"${prompt.slice(0, 120)}"*.

- **Escapement Refactor** (a7c4e901) is actively verifying the smooth-scroll glide in /Users/ericcao/dev/agent-console/src/useSmoothScroll.ts:24-48 and src/App.tsx:42.
- **Ledger Sync Worker** (b391d204) is still holding on shell approval for https://coinbase.ghe.com/cb/settlement-core/pull/4182.

\`\`\`typescript
// Live-streamed Shiki toki-light block
export function paceReveal(remaining: number, dtMs: number): number {
  const alpha = 1 - Math.exp(-Math.min(50, dtMs) / 80);
  return Math.max(remaining * alpha, (60 * dtMs) / 1000);
}
\`\`\`

*Tip: send another message while a turn is streaming to test the **Steering** queue card & **Force send**, or type \`/btw <question>\` for an isolated side answer.*`
      : `Acknowledged in **${session?.name ?? 'worker'}** (disconnected preview).

Reviewed your note regarding *"${prompt.slice(0, 100)}"* and queued the corresponding diff check against \`${session?.branch ?? 'main'}\`.`;

    const startedAt = new Date().toISOString();
    const thinkingText = isManager
      ? 'Checking active worker states and preparing a concise update for Eric.'
      : 'Scanning local worktree context and preparing worker reply.';

    // Phase 1: Start stream with thinking + active tool
    this.pushTimer(
      sessionId,
      () => {
        this.setState((prev) => ({
          ...prev,
          streams: {
            ...prev.streams,
            [sessionId]: {
              sessionId,
              text: '',
              thinking: thinkingText,
              tools: [tool],
              startedAt,
            },
          },
        }));
      },
      260,
    );

    // Phase 2: Finish tool and stream chunks incrementally
    const doneOutput = isManager
      ? '4 active sessions (1 working, 1 needs_attention, 1 done, 1 idle)'
      : 'Matched 3 references in worktree';
    const doneTool: ToolCallRecord = {
      ...tool,
      status: 'done',
      durationMs: 420,
      output: doneOutput,
      result: doneOutput,
    };

    const chunkSize = 42;
    let delay = 820;
    for (let offset = chunkSize; offset <= fullReply.length + chunkSize; offset += chunkSize) {
      const slice = fullReply.slice(0, Math.min(fullReply.length, offset));
      const d = delay;
      this.pushTimer(
        sessionId,
        () => {
          this.setState((prev) => ({
            ...prev,
            streams: {
              ...prev.streams,
              [sessionId]: {
                sessionId,
                text: slice,
                thinking: thinkingText,
                tools: [doneTool],
                startedAt,
              },
            },
          }));
        },
        d,
      );
      delay += 120;
    }

    // Phase 3: Commit final message and check for any queued steering messages
    this.pushTimer(
      sessionId,
      () => {
        const committed: TranscriptMessage = {
          id: `m-${Date.now()}-a`,
          role: 'assistant',
          author: isManager ? 'Manager' : session?.name ?? 'Worker',
          stopReason: 'end_turn',
          text: fullReply,
          thinking: thinkingText,
          tools: [doneTool],
          at: new Date().toISOString(),
          project: isManager ? 'Toki Console' : undefined,
        };

        const queued = this.state.pending.filter((p) => p.sessionId === sessionId && p.state === 'queued');

        this.setState((prev) => {
          const nextStreams = { ...prev.streams };
          delete nextStreams[sessionId];
          const nextLifecycle = queued.length > 0 ? 'working' : 'idle';
          return {
            ...prev,
            streams: nextStreams,
            sessions: prev.sessions.map((s) =>
              s.id === sessionId
                ? {
                    ...s,
                    state: nextLifecycle,
                    lifecycle: nextLifecycle,
                    stepText: fullReply.replace(/^for-eric\s*/, '').slice(0, 88),
                    updatedAt: new Date().toISOString(),
                  }
                : s,
            ),
            transcripts: {
              ...prev.transcripts,
              [sessionId]: [...(prev.transcripts[sessionId] ?? []), committed],
            },
          };
        });

        this.emitSweep(sessionId);

        if (queued.length > 0) {
          const nextQ = queued[0];
          this.deliverQueued(sessionId, nextQ);
        }
      },
      delay + 260,
    );
  }

  private deliverQueued(sessionId: string, pending: PendingMessageView) {
    const targetKey = pendingKey(pending.id);
    this.setState((prev) => ({
      ...prev,
      pending: prev.pending.filter((p) => pendingKey(p.id) !== targetKey),
      transcripts: {
        ...prev.transcripts,
        [sessionId]: [
          ...(prev.transcripts[sessionId] ?? []),
          {
            id: `m-${Date.now()}-q`,
            role: 'user',
            author: 'Eric',
            kind: 'normal',
            text: pending.text,
            images: pending.images,
            at: pending.sentAt,
          },
        ],
      },
    }));
    this.simulateAssistantStream(sessionId, pending.text);
  }

  interruptSession(sessionId: string) {
    this.clearTimers(sessionId);
    const draft = this.state.streams[sessionId];
    const session = this.state.sessions.find((s) => s.id === sessionId);
    this.setState((prev) => {
      const nextStreams = { ...prev.streams };
      delete nextStreams[sessionId];
      const appended =
        draft && draft.text.trim()
          ? [
              ...(prev.transcripts[sessionId] ?? []),
              {
                id: `m-${Date.now()}-int`,
                role: 'assistant' as const,
                author: session?.isManager ? 'Manager' : session?.name ?? 'Worker',
                stopReason: 'interrupted',
                text: `${draft.text}\n\n*(Interrupted)*`,
                thinking: draft.thinking,
                tools: draft.tools,
                at: new Date().toISOString(),
              },
            ]
          : prev.transcripts[sessionId] ?? [];
      return {
        ...prev,
        streams: nextStreams,
        sessions: prev.sessions.map((s) =>
          s.id === sessionId
            ? { ...s, state: 'idle', lifecycle: 'idle', compacting: false, stepText: 'Interrupted by user' }
            : s,
        ),
        transcripts: {
          ...prev.transcripts,
          [sessionId]: appended,
        },
      };
    });
    this.emitToast(`Interrupted ${session?.name ?? 'session'}`);
  }

  forceSend(sessionId: string) {
    const queued = this.state.pending.find((p) => p.sessionId === sessionId && p.state === 'queued');
    if (!queued) return;
    const queuedKey = pendingKey(queued.id);
    this.setState((prev) => ({
      ...prev,
      pending: prev.pending.map((p) =>
        pendingKey(p.id) === queuedKey ? { ...p, state: 'sending', status: 'sending' } : p,
      ),
    }));
    this.interruptSession(sessionId);
    window.setTimeout(() => {
      this.deliverQueued(sessionId, queued);
    }, 180);
  }

  dismissPending(id: number | string) {
    const targetKey = pendingKey(id);
    this.setState((prev) => ({
      ...prev,
      pending: prev.pending.filter((p) => pendingKey(p.id) !== targetKey),
    }));
  }

  // --- /btw side question ---
  private runBtw(question: string) {
    const id = `btw-${Date.now()}`;
    const initial: BtwAnswer = {
      id,
      question,
      answer: '',
      streaming: true,
      at: new Date().toISOString(),
    };
    this.setState((prev) => ({
      ...prev,
      btwAnswers: [...prev.btwAnswers, initial],
    }));

    const reply = `Side answer (isolated Pi process — manager undisturbed): Regarding "${question}", Toki keeps the manager session idle and writes nothing to its transcript.`;
    let pos = 0;
    const step = () => {
      pos = Math.min(reply.length, pos + 24);
      const done = pos >= reply.length;
      this.setState((prev) => ({
        ...prev,
        btwAnswers: prev.btwAnswers.map((b) =>
          b.id === id ? { ...b, answer: reply.slice(0, pos), streaming: !done } : b,
        ),
      }));
      if (!done) window.setTimeout(step, 55);
    };
    window.setTimeout(step, 220);
  }

  dismissBtw(id: string) {
    this.setState((prev) => ({
      ...prev,
      btwAnswers: prev.btwAnswers.filter((b) => b.id !== id),
    }));
  }

  // --- Earlier messages ---
  loadEarlier(sessionId: string) {
    if (!this.state.earlierAvailable[sessionId]) return;
    this.setState((prev) => ({
      ...prev,
      earlierAvailable: { ...prev.earlierAvailable, [sessionId]: false },
      transcripts: {
        ...prev.transcripts,
        [sessionId]: [...EARLIER_MANAGER_MESSAGES, ...(prev.transcripts[sessionId] ?? [])],
      },
    }));
  }

  // --- Tool call detail expansion & file path verification helpers ---
  getToolCallDetails(sessionId: string, toolCallId: string): { input: Record<string, unknown>; output: string | null } | null {
    const messages = this.state.transcripts[sessionId] ?? [];
    for (const msg of messages) {
      const hit = msg.tools?.find((t) => t.id === toolCallId);
      if (hit) {
        return {
          input: hit.fullInput ?? hit.input,
          output: hit.fullOutput ?? hit.output ?? hit.result ?? null,
        };
      }
    }
    return null;
  }

  verifyFilePaths(paths: string[]): Record<string, boolean> {
    const verified: Record<string, boolean> = {};
    for (const rawPath of paths) {
      const normalized = rawPath.replace(/^\.\//, '');
      let found = false;
      for (const repo of this.state.repos) {
        for (const file of repo.files) {
          const full = `${repo.path}/${file.path}`;
          if (
            normalized === file.path ||
            normalized === full ||
            full.endsWith(`/${normalized}`) ||
            file.path.endsWith(`/${normalized}`)
          ) {
            found = true;
            break;
          }
        }
        if (found) break;
      }
      verified[rawPath] = found;
    }
    return verified;
  }

  // --- Session mutations ---
  toggleSupervise(sessionId: string) {
    this.setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => (s.id === sessionId && !s.isManager ? { ...s, supervised: !s.supervised } : s)),
    }));
  }

  setDone(sessionId: string, done: boolean) {
    this.setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId && !s.isManager
          ? {
              ...s,
              done,
              state: done ? 'done' : 'idle',
              lifecycle: done ? 'done' : 'idle',
              updatedAt: new Date().toISOString(),
            }
          : s,
      ),
    }));
    if (done) this.emitSweep(sessionId);
  }

  setArchived(sessionId: string, archived: boolean) {
    const target = this.state.sessions.find((x) => x.id === sessionId);
    if (!target || target.isManager) return;
    if (archived && target.state === 'working') {
      this.emitToast('Cannot archive a working session', 'warn');
      return;
    }
    this.setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => (s.id === sessionId && !s.isManager ? { ...s, archived } : s)),
    }));
    this.emitToast(archived ? `Archived ${target.name}` : `Restored ${target.name}`);
  }

  archiveAllDone() {
    let count = 0;
    this.setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => {
        if (!s.isManager && !s.archived && s.state !== 'working' && (s.done || s.state === 'done')) {
          count += 1;
          return { ...s, archived: true };
        }
        return s;
      }),
    }));
    this.emitToast(
      count > 0 ? `Closed and archived ${count} done session${count === 1 ? '' : 's'}` : 'No done sessions to archive',
    );
  }

  setSessionModel(sessionId: string, model: string) {
    const resolvedModel = model || this.state.availableModels[0] || 'anthropic/claude-opus-5-5';
    this.setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) => (s.id === sessionId ? { ...s, model: resolvedModel } : s)),
      settings: sessionId === prev.managerId ? { ...prev.settings, managerModel: resolvedModel } : prev.settings,
      availableModels:
        model && !prev.availableModels.includes(model)
          ? [...prev.availableModels, model]
          : prev.availableModels,
    }));
    this.emitToast(`Model switched to ${model || 'Default model'}`);
  }

  setAvailableModels(models: string[]) {
    const clean = Array.from(new Set(models.map((m) => m.trim()).filter(Boolean)));
    this.setState((prev) => ({ ...prev, availableModels: clean }));
  }

  spawnSession(req: SpawnSessionRequest) {
    const hex = Array.from({ length: 8 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    const id = `${hex}-4190-4a8e-9b11-${Date.now().toString(16).slice(-12).padStart(12, '0')}`;
    const repo = req.repo?.trim() ?? '';
    const matchedRepo = repo
      ? this.state.repos.find((r) => r.path === repo || r.id === repo || r.name === repo)
      : undefined;
    const repoName = matchedRepo?.name ?? (repo ? repo.split('/').filter(Boolean).pop() ?? repo : 'workspace');
    const resolvedModel = req.model?.trim() || this.state.settings.managerModel;
    const isGitRepo = matchedRepo ? matchedRepo.isGit !== false : Boolean(repo);
    const worktree = Boolean(req.worktree && isGitRepo);

    const created: AgentView = {
      id,
      sessionId: id,
      name: req.name.trim() || `Worker ${hex.slice(0, 4)}`,
      agent: req.agent,
      renderer: req.agent === 'pi' ? 'pi-native' : 'terminal',
      model: resolvedModel,
      repo: matchedRepo?.path ?? repo,
      repoName,
      cwd: matchedRepo?.path ?? (repo || '/Users/ericcao/dev'),
      branch: worktree ? `work/${hex.slice(0, 6)}` : matchedRepo?.branch,
      worktree,
      state: 'idle',
      lifecycle: 'idle',
      supervised: req.supervised,
      done: false,
      archived: false,
      stepText: req.prompt ? req.prompt.slice(0, 80) : 'Ready for instructions',
      updatedAt: new Date().toISOString(),
      pluginControls: req.agent === 'pi' ? { canInterrupt: true, canForceSend: true, canSetModel: true } : undefined,
    };

    this.setState((prev) => ({
      ...prev,
      sessions: [prev.sessions[0], created, ...prev.sessions.slice(1)],
      transcripts: { ...prev.transcripts, [id]: [] },
    }));

    this.emitToast(`Spawned ${created.name}`);
    if (req.prompt.trim()) {
      this.sendMessage(id, req.prompt.trim());
    }
    return id;
  }

  // --- Questions ---
  answerQuestionGroup(groupKey: string, answers: Array<{ key: string; option: string | string[]; note?: string }>) {
    const nowIso = new Date().toISOString();
    const formattedEntries: Array<{
      question: { id: string; question: string; multiSelect?: boolean };
      option: string | string[];
      note?: string;
    }> = [];

    this.setState((prev) => {
      const nextQuestions = prev.questions.map((q) => {
        if (q.groupKey !== groupKey || q.status !== 'open') return q;
        const found = answers.find((a) => a.key === q.key);
        if (!found) return q;
        formattedEntries.push({ question: q, option: found.option, note: found.note });
        return {
          ...q,
          status: 'answered' as const,
          answer: found.option,
          note: found.note,
          closedAt: nowIso,
        };
      });

      const answerMsg: TranscriptMessage = {
        id: `m-ans-${Date.now()}`,
        role: 'user',
        author: 'Eric',
        kind: 'answer',
        text: formatQuestionGroupAnswer(formattedEntries),
        at: nowIso,
      };

      return {
        ...prev,
        questions: nextQuestions,
        transcripts: {
          ...prev.transcripts,
          [prev.managerId]: [...(prev.transcripts[prev.managerId] ?? []), answerMsg],
        },
      };
    });

    this.emitToast('Submitted answers to manager');
  }

  dismissQuestion(key: string) {
    this.setState((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.key === key ? { ...q, status: 'dismissed', closedAt: new Date().toISOString() } : q,
      ),
    }));
  }

  // --- Bulletins ---
  replyToBulletin(bulletinId: string, replyText: string) {
    const b = this.state.bulletins.find((x) => x.id === bulletinId);
    const trimmed = replyText.trim();
    if (!b || !trimmed) return;

    // Retry-safe: only send to manager if replySent hasn't already succeeded for this retry cycle
    if (!b.replySent) {
      this.sendMessage(this.state.managerId, `Reply to bulletin ${b.id} (${b.title}): ${trimmed}`);
      this.setState((prev) => ({
        ...prev,
        bulletins: prev.bulletins.map((x) => (x.id === bulletinId ? { ...x, replySent: true } : x)),
      }));
    }

    this.setState((prev) => ({
      ...prev,
      bulletins: prev.bulletins.map((x) =>
        x.id === bulletinId ? { ...x, status: 'dismissed', replySent: false } : x,
      ),
    }));
  }

  dismissBulletin(bulletinId: string, dismissed = true) {
    this.setState((prev) => ({
      ...prev,
      bulletins: prev.bulletins.map((x) =>
        x.id === bulletinId
          ? { ...x, status: dismissed ? 'dismissed' : 'active', replySent: false }
          : x,
      ),
    }));
    this.emitToast(dismissed ? 'Bulletin dismissed' : 'Bulletin restored');
  }

  // --- Pull Requests ---
  addPr(url: string) {
    const parsed = parsePrUrl(url);
    if (!parsed) {
      this.emitToast('Enter a valid github.com or coinbase.ghe.com PR URL', 'warn');
      return false;
    }
    const existing = this.state.prs.find((p) => p.url === parsed.url);
    if (existing) {
      this.dismissPr(existing.id, false);
      return true;
    }
    const created: PrView = {
      id: `pr-${Date.now()}`,
      url: parsed.url,
      host: parsed.host,
      owner: parsed.owner,
      repo: parsed.repo,
      number: parsed.number,
      title: `Tracked pull request #${parsed.number} (disconnected preview)`,
      state: 'open',
      headSha: '7b41c09e2f11a843',
      headRefName: `pr-${parsed.number}`,
      baseRefName: 'main',
      reviewDecision: 'review_required',
      reviewChecks: [{ name: 'Heimdall', status: 'pending' }],
      ciState: 'pending',
      dismissed: false,
      updatedAt: new Date().toISOString(),
    };
    this.setState((prev) => ({ ...prev, prs: [created, ...prev.prs] }));
    this.emitToast(`Added ${parsed.owner}/${parsed.repo} #${parsed.number}`);
    return true;
  }

  refreshPr(prId: string) {
    this.setState((prev) => ({
      ...prev,
      prs: prev.prs.map((p) => (p.id === prId ? { ...p, updatedAt: new Date().toISOString() } : p)),
    }));
    this.emitToast('PR status refreshed (local mock)');
  }

  dismissPr(prId: string, dismissed = true) {
    this.setState((prev) => ({
      ...prev,
      prs: prev.prs.map((p) => (p.id === prId ? { ...p, dismissed } : p)),
    }));
  }

  // --- Settings & Handoff ---
  updateSettings(patch: Partial<ConsoleSettings>) {
    this.setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
      sessions:
        patch.managerModel !== undefined
          ? prev.sessions.map((s) => (s.id === prev.managerId ? { ...s, model: patch.managerModel! } : s))
          : prev.sessions,
    }));
  }

  setSelectedCodeRoots(ids: string[]) {
    this.setState((prev) => ({ ...prev, selectedCodeRoots: ids.slice(0, 8) }));
  }

  startHandoff() {
    const manager = this.state.sessions.find((s) => s.id === this.state.managerId);
    if (!manager || this.state.handoff.active || manager.state === 'working') return;
    this.setState((prev) => ({
      ...prev,
      handoff: { active: true, step: 1, detail: 'Recording manager handoff notes…' },
    }));
    window.setTimeout(() => {
      this.setState((prev) =>
        prev.handoff.active
          ? {
              ...prev,
              handoff: { active: true, step: 2, detail: 'Spawning replacement manager & migrating questions…' },
            }
          : prev,
      );
    }, 1600);
    window.setTimeout(() => {
      this.setState((prev) =>
        prev.handoff.active
          ? {
              ...prev,
              handoff: {
                active: true,
                step: 3,
                detail: 'Ensuring replacement manager is live and stopping prior session…',
              },
            }
          : prev,
      );
    }, 3200);
    window.setTimeout(() => {
      this.setState((prev) =>
        prev.handoff.active
          ? {
              ...prev,
              handoff: {
                active: true,
                step: 4,
                detail: 'Handoff complete — Chronos Manager is ready on a fresh context window.',
              },
            }
          : prev,
      );
      this.emitToast('Manager handoff complete');
    }, 4600);
  }

  dismissHandoff() {
    this.setState((prev) => ({
      ...prev,
      handoff: { active: false, step: 1, detail: '' },
    }));
  }
}

export const tokiClient = new DisconnectedTokiClient();
