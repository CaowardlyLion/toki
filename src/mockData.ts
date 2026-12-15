import type { ConsoleState, TranscriptMessage } from '../shared/types.ts';

const now = Date.now();
const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();
const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();
const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();
const minsAhead = (m: number) => new Date(now + m * 60_000).toISOString();

export const MANAGER_ID = '00000001-4190-4a8e-9b11-000000000001';
export const WORKER_ESCAPEMENT_ID = 'a7c4e901-81a2-49d0-912c-4488a12b3301';
export const WORKER_LEDGER_ID = 'b391d204-55b0-4e11-a210-9910c31f4402';
export const WORKER_ASTRA_ID = 'c812f550-92c1-44d8-8812-3300d42e5503';
export const WORKER_BDOCS_ID = 'd409a882-31f9-4b22-b771-1188e53a6604';
export const WORKER_ARCHIVED_ID = 'e119b773-12d4-4a33-c992-5511f64b7705';

export const DEFAULT_AVAILABLE_MODELS: string[] = [
  'anthropic/claude-opus-5-5',
  'anthropic/claude-sonnet-4-5',
  'cbhq-openai/gpt-6.1-sol',
  'cbhq-openai/gpt-6.2-astra',
  'cbhq-google/gemini-4-hydrogen',
];

export const EARLIER_MANAGER_MESSAGES: TranscriptMessage[] = [
  {
    id: 'msg-early-1',
    role: 'user',
    author: 'Eric',
    kind: 'normal',
    text: 'Morning! Can we kick off the scroll-glide tuning and check why the settlement-core webhook PR has a pending Heimdall check?',
    at: minsAgo(148),
    project: 'Toki Console',
  },
  {
    id: 'msg-early-2',
    role: 'assistant',
    author: 'Manager',
    stopReason: 'end_turn',
    text: `for-eric
On it. I spun up **Escapement Refactor** (a7c4e901) on \`agent-console\` to refine the 80ms exponential scroll glide, and **Ledger Sync Worker** (b391d204) on \`settlement-core\` to inspect the Heimdall policy rule on https://coinbase.ghe.com/cb/settlement-core/pull/4182.`,
    thinking:
      'Eric asked for two parallel tracks: scroll physics in agent-console and Heimdall review triage in settlement-core. Spawn supervised workers with appropriate routing models.',
    tools: [
      {
        id: 'tc-early-1',
        name: 'mux_spawn_session',
        input: { name: 'Escapement Refactor', repo: '~/dev/agent-console', model: 'cbhq-openai/gpt-6.1-sol' },
        output: 'Spawned session a7c4e901-81a2-49d0-912c-4488a12b3301 (supervised)',
        result: 'Spawned session a7c4e901-81a2-49d0-912c-4488a12b3301 (supervised)',
        status: 'done',
        durationMs: 410,
      },
    ],
    at: minsAgo(145),
    project: 'Toki Console',
  },
];

export function createInitialState(): ConsoleState {
  const review4182 = {
    headSha: '9f3a12e',
    completed: 2,
    total: 2,
    blockers: 0,
    majors: 1,
    minors: 2,
    failed: 0,
    reviewers: [
      { name: 'Astra Review — #4182', sessionId: WORKER_ASTRA_ID, status: 'done' as const },
    ],
  };

  const review914 = {
    headSha: '4d20b81',
    completed: 1,
    total: 2,
    blockers: 1,
    majors: 0,
    minors: 1,
    failed: 1,
    reviewers: [
      { name: 'Astra UI Pass — #914', sessionId: WORKER_ESCAPEMENT_ID, status: 'done' as const },
      { name: 'Astra Perf Pass — #914', sessionId: WORKER_BDOCS_ID, status: 'error' as const },
    ],
  };

  const review927 = {
    headSha: '8c11e40',
    completed: 2,
    total: 2,
    blockers: 0,
    majors: 0,
    minors: 0,
    failed: 0,
    reviewers: [
      { name: 'Astra Review — #927', sessionId: WORKER_ASTRA_ID, status: 'done' as const },
    ],
  };

  const review931 = {
    headSha: '5a77f12',
    completed: 0,
    total: 0,
    blockers: 0,
    majors: 0,
    minors: 0,
    failed: 0,
    skipped: true,
    reviewers: [],
  };

  return {
    connected: true,
    toshiConnected: false,
    managerId: MANAGER_ID,
    availableModels: [...DEFAULT_AVAILABLE_MODELS],
    sessions: [
      {
        id: MANAGER_ID,
        sessionId: MANAGER_ID,
        name: 'Chronos Manager',
        isManager: true,
        agent: 'pi',
        renderer: 'pi-native',
        model: 'anthropic/claude-opus-5-5',
        thinking: null,
        repo: '/Users/ericcao/dev',
        repoName: 'dev',
        cwd: '/Users/ericcao/dev',
        branch: 'main',
        state: 'idle',
        lifecycle: 'idle',
        supervised: true,
        done: false,
        archived: false,
        stepText: 'Coordinating 3 active workers across Toki & Settlement',
        updatedAt: minsAgo(2),
        pluginControls: { canInterrupt: true, canForceSend: true, canSetModel: true },
      },
      {
        id: WORKER_LEDGER_ID,
        sessionId: WORKER_LEDGER_ID,
        name: 'Ledger Sync Worker',
        agent: 'pi',
        renderer: 'pi-native',
        model: 'cbhq-openai/gpt-6.1-sol',
        thinking: 'medium',
        repo: '/Users/ericcao/dev/settlement-core',
        repoName: 'settlement-core',
        cwd: '/Users/ericcao/dev/settlement-core',
        branch: 'fix/webhook-idempotency',
        worktree: true,
        state: 'needs_attention',
        lifecycle: 'needs_attention',
        attentionReason: 'prompt',
        supervised: true,
        done: false,
        archived: false,
        stepText: 'Waiting for shell approval to run integration replay suite',
        updatedAt: minsAgo(3),
        approval: {
          id: 'appr-1',
          command: 'go test ./internal/settlement/... -run TestWebhookIdempotencyReplay -count=1 -race',
          at: minsAgo(3),
          toshiUrl: 'toshi://session/b391d204-55b0-4e11-a210-9910c31f4402',
          live: {
            title: 'Allow running Go race detector?',
            text: 'Ledger Sync Worker wants to execute `TestWebhookIdempotencyReplay` with `-race` against the local test Postgres instance.',
            options: ['Allow once', 'Allow for session', 'Deny'],
          },
        },
        pluginControls: { canInterrupt: true, canForceSend: true, canSetModel: true },
      },
      {
        id: WORKER_ESCAPEMENT_ID,
        sessionId: WORKER_ESCAPEMENT_ID,
        name: 'Escapement Refactor',
        agent: 'pi',
        renderer: 'pi-native',
        model: 'cbhq-openai/gpt-6.1-sol',
        thinking: 'medium',
        repo: '/Users/ericcao/dev/agent-console',
        repoName: 'agent-console',
        cwd: '/Users/ericcao/dev/agent-console',
        branch: 'feat/horological-scroll',
        worktree: true,
        state: 'working',
        lifecycle: 'working',
        supervised: true,
        done: false,
        archived: false,
        stepText: 'Verifying 80ms rAF scroll glide and earlier-page offset anchoring in MessageList.tsx',
        updatedAt: minsAgo(1),
        pluginControls: { canInterrupt: true, canForceSend: true, canSetModel: true },
      },
      {
        id: WORKER_ASTRA_ID,
        sessionId: WORKER_ASTRA_ID,
        name: 'Astra Review — #4182',
        agent: 'pi',
        renderer: 'pi-native',
        model: 'cbhq-openai/gpt-6.2-astra',
        thinking: 'high',
        repo: '/Users/ericcao/dev/settlement-core',
        repoName: 'settlement-core',
        cwd: '/Users/ericcao/dev/settlement-core',
        branch: 'review/pr-4182',
        worktree: true,
        state: 'done',
        lifecycle: 'done',
        supervised: true,
        done: true,
        archived: false,
        stepText: 'Submitted round 2 review-findings (0 blockers, 1 major, 2 minor)',
        updatedAt: minsAgo(14),
        pluginControls: { canInterrupt: true, canForceSend: true, canSetModel: true },
      },
      {
        id: WORKER_BDOCS_ID,
        sessionId: WORKER_BDOCS_ID,
        name: 'Bdocs Indexer',
        agent: 'pi',
        renderer: 'pi-native',
        model: 'cbhq-google/gemini-4-hydrogen',
        thinking: 'high',
        repo: '/Users/ericcao/dev/payment-gateway',
        repoName: 'payment-gateway',
        cwd: '/Users/ericcao/dev/payment-gateway',
        branch: 'chore/bdocs-toc-links',
        worktree: false,
        state: 'idle',
        lifecycle: 'idle',
        supervised: false,
        done: false,
        archived: false,
        stepText: 'Updated cross-reference anchors in payment-gateway RFC',
        updatedAt: minsAgo(36),
        pluginControls: { canInterrupt: true, canForceSend: true, canSetModel: true },
      },
      {
        id: WORKER_ARCHIVED_ID,
        sessionId: WORKER_ARCHIVED_ID,
        name: 'Old Migration Cleanup',
        agent: 'claude',
        renderer: 'terminal',
        model: 'anthropic/claude-opus-5-5',
        repo: '/Users/ericcao/dev/settlement-core',
        repoName: 'settlement-core',
        cwd: '/Users/ericcao/dev/settlement-core',
        branch: 'chore/drop-v1-table',
        worktree: true,
        state: 'done',
        lifecycle: 'done',
        supervised: false,
        done: true,
        archived: true,
        stepText: 'Merged PR #4150 and pruned worktree',
        updatedAt: minsAgo(320),
      },
    ],
    earlierAvailable: {
      [MANAGER_ID]: true,
      [WORKER_ESCAPEMENT_ID]: false,
      [WORKER_LEDGER_ID]: false,
    },
    streams: {},
    pending: [],
    btwAnswers: [],
    transcripts: {
      [MANAGER_ID]: [
        {
          id: 'msg-gateway-1',
          role: 'assistant',
          author: 'Manager',
          project: 'Gateway Failover',
          stopReason: 'end_turn',
          thinking: 'Summarize Bdocs Indexer verification pass on the failover runbook.',
          text: `for-eric
**Bdocs Indexer** (d409a882) finished auditing the regional failover checklist in https://bdocs.cbhq.net/d/payment-gateway-failover/v/2 and confirmed all Route53 weight thresholds match \`config/failover.yaml\`.

- Primary region \`us-east-1\` health interval remains \`2500ms\` with a \`2.5%\` circuit-breaker threshold across \`200\` requests.
- Zero broken section anchors remain; the bulletin is marked *looks finished* whenever you want to close it out.`,
          at: minsAgo(48),
        },
        {
          id: 'msg-other-1',
          role: 'assistant',
          author: 'Manager',
          stopReason: 'end_turn',
          thinking: 'Clarify transaction rollback behavior for Eric when concurrent approvals race.',
          text: `for-eric
Processing a webhook credit writes to the ledger and dedupe tables inside a single Postgres transaction, but acquiring \`pg_advisory_xact_lock\` *before* the \`EXISTS\` check is what closes the race window:

\`\`\`mermaid
flowchart LR
  A[Webhook Retry] --> B[BEGIN TX]
  B --> C[pg_advisory_xact_lock]
  C --> D{webhook_dedupe EXISTS?}
  D -- yes --> E[No-op COMMIT]
  D -- no --> F[Apply Credit + Insert Dedupe]
  F --> G[COMMIT & Release Lock]
\`\`\`

If a concurrent retry arrives while the first transaction is still open, Postgres serializes the second reader until \`COMMIT\` or \`ROLLBACK\` releases the lock.`,
          at: minsAgo(38),
        },
        {
          id: 'msg-user-1',
          role: 'user',
          author: 'Eric',
          kind: 'normal',
          text: 'Give me the concise status across Toki scroll tuning and the Settlement webhook fix, plus confirm what is ready to merge.',
          at: minsAgo(16),
          project: 'Toki Console',
        },
        {
          id: 'msg-asst-1a',
          role: 'assistant',
          author: 'Manager',
          project: 'Toki Console',
          stopReason: 'toolUse',
          thinking:
            'Inspect the smooth-scroll constants and check App.tsx shell integration before summarizing.',
          tools: [
            {
              id: 'tc-main-1a',
              name: 'read_file',
              input: { path: '/Users/ericcao/dev/agent-console/src/useSmoothScroll.ts' },
              output: 'Read 114 lines (80ms TAU_MS, 80px STICK_THRESHOLD)',
              result: 'Read 114 lines (80ms TAU_MS, 80px STICK_THRESHOLD)',
              truncated: true,
              fullInput: {
                path: '/Users/ericcao/dev/agent-console/src/useSmoothScroll.ts',
                startLine: 1,
                endLine: 114,
              },
              fullOutput:
                'const STICK_THRESHOLD = 80;\nconst TAU_MS = 80;\nconst FRAME_CAP_MS = 50;\n// Verified upward wheel unlock + touchstart glide cancel + 2x viewport snap.',
              status: 'done',
              durationMs: 62,
            },
          ],
          text: 'Checking smooth-scroll constants and shell mount lifecycle…',
          at: minsAgo(15),
        },
        {
          id: 'msg-asst-1b',
          role: 'assistant',
          author: 'Manager',
          project: 'Toki Console',
          stopReason: 'toolUse',
          thinking: 'Check active worker sessions via Toshi MCP before replying.',
          tools: [
            {
              id: 'tc-main-1b',
              name: 'mcp__toshi__mux_list_sessions',
              input: { supervised: true },
              output: '4 active sessions (Escapement Refactor working, Ledger Sync Worker needs approval)',
              result: '4 active sessions (Escapement Refactor working, Ledger Sync Worker needs approval)',
              status: 'done',
              durationMs: 118,
            },
          ],
          text: 'Checking worker statuses across agent-console and settlement-core…',
          at: minsAgo(14),
        },
        {
          id: 'msg-asst-1',
          role: 'assistant',
          author: 'Manager',
          project: 'Toki Console',
          stopReason: 'end_turn',
          text: `for-eric
Both active tracks are converging cleanly—here is where things stand:

- **Toki Console:** https://github.com/eric-cao/toki-preview/pull/914 has the \`80ms\` exponential scroll glide in /Users/ericcao/dev/agent-console/src/useSmoothScroll.ts:24-48 and shell mount lifecycle in src/App.tsx:42 (dependencies pinned in package.json). Architecture notes live in https://bdocs.cbhq.net/d/toki-architecture-rfc/v/7.
- **Settlement Reliability:** https://coinbase.ghe.com/cb/settlement-core/pull/4182 has all deterministic checks green and cleared round 2 of Astra review with zero blockers. One major lock-ordering note was patched in \`internal/settlement/webhook_handler.go\`:

\`\`\`diff
--- a/internal/settlement/webhook_handler.go
+++ b/internal/settlement/webhook_handler.go
@@ -89,14 +89,14 @@ func (h *Handler) ProcessWebhook(ctx context.Context, ev WebhookEvent) error {
 	}
 	defer tx.Rollback()
 
+	// Acquire xact lock first to prevent TOCTOU double-credit races
+	if _, err := tx.ExecContext(ctx, "SELECT pg_advisory_xact_lock($1)", advisoryLockKey(ev.IdempotencyKey)); err != nil {
+		return fmt.Errorf("acquire advisory lock: %w", err)
+	}
+
 	var exists bool
 	if err := tx.QueryRowContext(
 		ctx,
 		"SELECT EXISTS(SELECT 1 FROM webhook_dedupe WHERE idempotency_key = $1)",
 		ev.IdempotencyKey,
 	).Scan(&exists); err != nil {
 		return fmt.Errorf("lookup dedupe key: %w", err)
 	}
-	if _, err := tx.ExecContext(ctx, "SELECT pg_advisory_xact_lock($1)", advisoryLockKey(ev.IdempotencyKey)); err != nil {
-		return fmt.Errorf("acquire advisory lock: %w", err)
-	}
 	if exists {
 		return nil
 	}
\`\`\`

I sent worker b391d204 to verify the lock ordering and queue \`go test -race\`.`,
          at: minsAgo(14),
        },
        {
          id: 'msg-wake-1',
          role: 'user',
          kind: 'console',
          text: '[Console] **Ledger Sync Worker** (b391d204) updated `internal/settlement/webhook_handler.go` (moved `pg_advisory_xact_lock` ahead of dedupe SELECT).',
          at: minsAgo(10),
          project: 'Settlement Reliability',
        },
        {
          id: 'msg-asst-2',
          role: 'assistant',
          author: 'Manager',
          project: 'Settlement Reliability',
          stopReason: 'end_turn',
          thinking:
            'Verify the diff on #4182 and confirm live check states before reporting back to Eric.',
          tools: [
            {
              id: 'tc-main-2',
              name: 'gh_pr_status',
              input: { url: 'https://coinbase.ghe.com/cb/settlement-core/pull/4182' },
              output: 'OPEN · CI SUCCESS · Heimdall Pending · Mandatory Control Review Approved',
              result: 'OPEN · CI SUCCESS · Heimdall Pending · Mandatory Control Review Approved',
              status: 'done',
              durationMs: 318,
            },
          ],
          text: `for-eric
I verified the fix on https://coinbase.ghe.com/cb/settlement-core/pull/4182 (\`9f3a12e\`): concurrent webhook retries now serialize cleanly on the transaction-scoped advisory lock before touching \`webhook_dedupe\`, and \`Mandatory Control Review\` already cleared while Heimdall finishes.

Worker b391d204 is paused only on your shell approval to run \`go test -race\`, and https://github.com/eric-cao/toki-preview/pull/927 is already approved with zero Astra findings.`,
          at: minsAgo(6),
        },
        {
          id: 'msg-wake-2',
          role: 'user',
          kind: 'console',
          text: '[Console] **Astra Review — #4182** (c812f550) transitioned working → done. Round 2 findings delivered: 0 blockers, 1 major (patched), 2 minor.',
          at: minsAgo(5),
          project: 'Settlement Reliability',
        },
        {
          id: 'msg-collapsed-1',
          role: 'assistant',
          author: 'Manager',
          collapsed: true,
          stopReason: 'end_turn',
          text: 'Skipped Astra re-run on #4182 (`9f3a12e`) until `-race` replay passes; updated the Settlement Reliability bulletin and linked the canary rollout questions.',
          tools: [
            {
              id: 'tc-fold-1',
              name: 'mux_write_to_session',
              input: { session: 'b391d204', message: 'Hold on Eric approval for -race replay' },
              output: 'Delivered to b391d204',
              result: 'Delivered to b391d204',
              status: 'done',
              durationMs: 142,
            },
          ],
          at: minsAgo(4),
          project: 'Settlement Reliability',
        },
        {
          id: 'msg-compaction-1',
          role: 'assistant',
          kind: 'compaction',
          text: 'Context compacted',
          at: minsAgo(3),
        },
        {
          id: 'msg-wake-3',
          role: 'user',
          kind: 'console',
          text: '[Console] **Escapement Refactor** (a7c4e901) running `vitest` suite on `useSmoothScroll.ts` (8/8 specs queued).',
          at: minsAgo(2),
          project: 'Toki Console',
        },
        {
          id: 'msg-collapsed-2',
          role: 'assistant',
          author: 'Manager',
          collapsed: true,
          stopReason: 'end_turn',
          text: 'Watching `vitest` completion on PR #914 and holding PR #4182 pending Eric shell approval.',
          at: minsAgo(1),
          project: 'Toki Console',
        },
      ],
      [WORKER_ESCAPEMENT_ID]: [
        {
          id: 'w1-m1',
          role: 'user',
          author: 'Chronos Manager',
          kind: 'agent',
          text: 'Tune `useSmoothScroll.ts` to use an 80ms exponential rAF glide with a 50ms frame cap and immediate upward wheel unlock.',
          at: minsAgo(42),
        },
        {
          id: 'w1-m2',
          role: 'assistant',
          author: 'Escapement Refactor',
          stopReason: 'toolUse',
          thinking: 'Check current scroll threshold and wheel listeners before modifying the rAF loop.',
          tools: [
            {
              id: 'w1-t1',
              name: 'read_file',
              input: { path: '/Users/ericcao/dev/agent-console/src/useSmoothScroll.ts' },
              output: 'Loaded src/useSmoothScroll.ts (114 lines)',
              result: 'Loaded src/useSmoothScroll.ts (114 lines)',
              status: 'done',
              durationMs: 44,
            },
            {
              id: 'w1-t2',
              name: 'edit_file',
              input: { path: '/Users/ericcao/dev/agent-console/src/useSmoothScroll.ts' },
              output: '',
              result: '',
              status: 'done',
              durationMs: 120,
            },
            {
              id: 'w1-t3',
              name: 'bash',
              input: { command: 'npx vitest run src/useSmoothScroll.test.ts' },
              output: 'Running 8 specs...',
              result: 'Running 8 specs...',
              status: 'running',
            },
          ],
          text: 'Updated the rAF glide physics in /Users/ericcao/dev/agent-console/src/useSmoothScroll.ts:24-48. Now running the unit test suite to verify upward-scroll unlock and >2 viewport snapping.',
          at: minsAgo(2),
        },
      ],
      [WORKER_LEDGER_ID]: [
        {
          id: 'w2-m1',
          role: 'user',
          author: 'Chronos Manager',
          kind: 'agent',
          text: 'Address the Astra major finding on line 84 of `internal/settlement/webhook_handler.go` (acquire advisory lock before reading dedupe state).',
          at: minsAgo(26),
        },
        {
          id: 'w2-m2',
          role: 'assistant',
          author: 'Ledger Sync Worker',
          stopReason: 'end_turn',
          tools: [
            {
              id: 'w2-t1',
              name: 'edit_file',
              input: { path: '/Users/ericcao/dev/settlement-core/internal/settlement/webhook_handler.go' },
              output: 'Moved pg_advisory_xact_lock ahead of dedupe SELECT.',
              result: 'Moved pg_advisory_xact_lock ahead of dedupe SELECT.',
              status: 'done',
              durationMs: 95,
            },
          ],
          text: 'Patched lock ordering in /Users/ericcao/dev/settlement-core/internal/settlement/webhook_handler.go:78-96. Awaiting shell approval to run `go test -race`.',
          at: minsAgo(3),
        },
      ],
      [WORKER_ASTRA_ID]: [
        {
          id: 'w3-m1',
          role: 'assistant',
          author: 'Astra Review — #4182',
          stopReason: 'end_turn',
          text: `Completed round 2 review on \`9f3a12e\` for https://coinbase.ghe.com/cb/settlement-core/pull/4182:

- **Line 84** · \`major\` · \`open\`: Dedupe lookup runs prior to transaction-scoped advisory lock, leaving a narrow TOCTOU window under concurrent webhook retries.
- **Line 118** · \`minor\` · \`fixed\`: Structured log now includes \`idempotency_key\`.
- **Line 142** · \`minor\` · \`open\`: Context timeout constant could be shared with \`settlement_config.go\`.`,
          at: minsAgo(14),
        },
      ],
      [WORKER_BDOCS_ID]: [
        {
          id: 'w4-m1',
          role: 'assistant',
          author: 'Bdocs Indexer',
          stopReason: 'end_turn',
          text: 'Refreshed section anchors in https://bdocs.cbhq.net/d/payment-gateway-failover/v/2 and verified zero broken links.',
          at: minsAgo(36),
        },
      ],
      [WORKER_ARCHIVED_ID]: [
        {
          id: 'w5-m1',
          role: 'assistant',
          author: 'Old Migration Cleanup',
          stopReason: 'end_turn',
          text: 'Dropped deprecated `v1_settlement_events` table after confirming 14 days of zero reads. PR #4150 merged cleanly.',
          at: minsAgo(320),
        },
      ],
    },
    projects: [
      { id: 'Toki Console', title: 'Toki Console', repo: 'agent-console' },
      { id: 'Settlement Reliability', title: 'Settlement Reliability', repo: 'settlement-core' },
      { id: 'Gateway Failover', title: 'Gateway Failover', repo: 'payment-gateway' },
      { id: 'Legacy Table Cleanup', title: 'Legacy Table Cleanup', repo: 'settlement-core' },
    ],
    questions: [
      {
        key: 'q-rollout-strategy',
        id: 'q-rollout-strategy',
        groupKey: 'grp-settlement-4182',
        bulletinId: 'b-settlement-4182',
        question: 'How should we stage the **webhook idempotency** rollout once `#4182` merges?',
        context:
          'Canary pods process ~4% of US retail settlement traffic and expose `pg_advisory_xact_lock` wait histograms in Prometheus. See `internal/settlement/webhook_handler.go:89`.',
        multiSelect: false,
        options: [
          {
            label: 'Canary 10% for 2 hours, then full rollout',
            detail: 'Lets us confirm `p99` lock-wait stays below **4ms** before shifting primary traffic.',
            recommended: true,
          },
          {
            label: 'Shadow-write mode for 24 hours',
            detail: 'Zero customer impact, but delays cleanup of the legacy `webhook_dedupe` index by a day.',
          },
          {
            label: 'Immediate 100% rollout behind feature flag',
            detail: 'Fastest path; instant kill-switch via *LaunchDarkly* if lock contention spikes.',
          },
        ],
        status: 'open',
        createdAt: minsAgo(6),
      },
      {
        key: 'q-telemetry-slices',
        id: 'q-telemetry-slices',
        groupKey: 'grp-settlement-4182',
        bulletinId: 'b-settlement-4182',
        question: 'Which alert channels should receive **canary lock-wait** anomalies?',
        context: 'Applies to the 2-hour canary soak window after `settlement-core` deploy.',
        multiSelect: true,
        options: [
          {
            label: '#settlement-oncall Slack channel',
            detail: 'Posts structured summaries with `idempotency_key` latency percentiles.',
            recommended: true,
          },
          {
            label: 'PagerDuty low-urgency queue',
            detail: 'Creates a non-waking incident if `p99 > 12ms` for 5 minutes.',
          },
          {
            label: 'Toki bulletin digest only',
            detail: 'Appends updates to bulletin `b-settlement-4182` without external pings.',
          },
        ],
        status: 'open',
        createdAt: minsAgo(6),
      },
      {
        key: 'q-closed-1',
        id: 'q-closed-1',
        groupKey: 'grp-prev',
        question: 'Should Toki render Mermaid edge labels with SVG text or HTML labels?',
        options: [
          { label: 'SVG text labels (htmlLabels: false)', recommended: true },
          { label: 'HTML foreignObject labels' },
        ],
        status: 'answered',
        answer: 'SVG text labels (htmlLabels: false)',
        note: 'Keeps DOMPurify sanitization clean and avoids overlap on Catmull-Rom curves.',
        createdAt: minsAgo(95),
        closedAt: minsAgo(88),
      },
      {
        key: 'q-closed-2',
        id: 'q-closed-2',
        groupKey: 'grp-prev-2',
        question: 'Archive Old Migration Cleanup worktree after #4150 merged?',
        options: [
          { label: 'Archive and prune worktree', recommended: true },
          { label: 'Keep session open for 24h' },
        ],
        status: 'dismissed',
        createdAt: hoursAgo(6),
        closedAt: hoursAgo(5),
      },
      {
        key: 'q-closed-3',
        id: 'q-closed-3',
        groupKey: 'grp-prev-3',
        bulletinId: 'b-settlement-4182',
        question: 'Should we run a manual backfill of `webhook_dedupe` before enabling advisory locks?',
        options: [
          { label: 'Run backfill first' },
          { label: 'Skip backfill (table already populated)', recommended: true },
        ],
        status: 'withdrawn',
        createdAt: hoursAgo(5),
        closedAt: hoursAgo(4),
      },
      {
        key: 'q-closed-4',
        id: 'q-closed-4',
        groupKey: 'grp-prev-4',
        question: 'Use `120ms` or `80ms` exponential decay for transcript smooth scroll?',
        options: [
          { label: '80ms decay', recommended: true },
          { label: '120ms decay' },
        ],
        status: 'superseded',
        createdAt: hoursAgo(8),
        closedAt: hoursAgo(7),
      },
      {
        key: 'q-closed-5',
        id: 'q-closed-5',
        groupKey: 'grp-prev-5',
        question: 'Trigger Astra review automatically on draft PRs?',
        options: [
          { label: 'Skip draft PRs', recommended: true },
          { label: 'Review drafts immediately' },
        ],
        status: 'replaced',
        createdAt: hoursAgo(12),
        closedAt: hoursAgo(11),
      },
    ],
    bulletins: [
      {
        id: 'b-settlement-4182',
        title: 'Settlement Webhook Idempotency: #4182 lock-ordering fix & race verification',
        project: 'Settlement Reliability',
        repo: 'settlement-core',
        state: 'needs-eric',
        status: 'active',
        summary:
          'PR #4182 now acquires a transaction-scoped Postgres advisory lock before reading `webhook_dedupe`, eliminating duplicate-credit races under retry storms. Round 2 Astra review passed with zero blockers; waiting on `-race` test approval and canary rollout sign-off.',
        links: [
          'https://coinbase.ghe.com/cb/settlement-core/pull/4182',
          'https://bdocs.cbhq.net/d/settlement-idempotency/v/3',
        ],
        linkEntries: [
          { label: 'cb/settlement-core #4182', url: 'https://coinbase.ghe.com/cb/settlement-core/pull/4182' },
          { label: 'RFC: Idempotent Webhooks', url: 'https://bdocs.cbhq.net/d/settlement-idempotency/v/3' },
        ],
        updates: [
          {
            id: 'bu-2',
            at: minsAgo(6),
            body: `Worker b391d204 moved \`pg_advisory_xact_lock\` ahead of the dedupe query in /Users/ericcao/dev/settlement-core/internal/settlement/webhook_handler.go:78-96 (commit \`9f3a12e\`) on https://coinbase.ghe.com/cb/settlement-core/pull/4182.

- **Astra round 2 (0 blockers):** Lock-ordering major finding patched; \`Mandatory Control Review\` already green.
- **Pending approval:** Waiting on shell approval to execute \`go test ./internal/settlement/... -race\`.
- **Rollout sign-off:** Confirm canary percentage and alert routing in the open questions above.`,
          },
          {
            id: 'bu-1',
            at: hoursAgo(4),
            body: 'Opened PR #4182 with initial Postgres advisory lock guard and triggered Astra review round 1.',
          },
        ],
        updatedAt: minsAgo(6),
        createdAt: hoursAgo(4),
      },
      {
        id: 'b-toki-scroll',
        title: 'Toki Horological Scroll Glide & Stream Pacing (#914)',
        project: 'Toki Console',
        repo: 'agent-console',
        state: 'in-progress',
        status: 'active',
        summary:
          'Refining the **80ms exponential smooth-scroll glide** and word-snapped streaming reveal so live manager answers settle without layout jank or reparsing completed Markdown blocks.',
        links: [
          'https://github.com/eric-cao/toki-preview/pull/914',
          'https://bdocs.cbhq.net/d/toki-architecture-rfc/v/7',
        ],
        linkEntries: [
          { label: 'eric-cao/toki-preview #914', url: 'https://github.com/eric-cao/toki-preview/pull/914' },
          { label: 'bdocs: Toki Architecture RFC', url: 'https://bdocs.cbhq.net/d/toki-architecture-rfc/v/7' },
        ],
        updates: [
          {
            id: 'bu-3',
            at: daysAgo(2),
            body: 'Worker a7c4e901 implemented 10-character lookahead word-boundary snapping in `useStreamReveal.ts` and verified surrogate-pair safety across https://github.com/eric-cao/toki-preview/pull/914.',
          },
        ],
        updatedAt: daysAgo(2),
        createdAt: daysAgo(3),
      },
      {
        id: 'b-gateway-failover',
        title: 'Payment Gateway Regional Failover Runbook & Anchor Audit',
        project: 'Gateway Failover',
        repo: 'payment-gateway',
        state: 'in-progress',
        status: 'active',
        looksFinished: true,
        summary:
          'All cross-region DNS weight switches and circuit-breaker thresholds are verified and documented in bdocs. Ready to close once you glance over the final checklist.',
        links: [
          'https://bdocs.cbhq.net/d/payment-gateway-failover/v/2',
        ],
        linkEntries: [
          { label: 'bdocs: Gateway Failover', url: 'https://bdocs.cbhq.net/d/payment-gateway-failover/v/2' },
        ],
        updates: [
          {
            id: 'bu-4',
            at: daysAgo(4),
            body: 'Worker d409a882 updated runbook anchors in https://bdocs.cbhq.net/d/payment-gateway-failover/v/2 and verified zero dead references across 14 sub-sections.',
          },
        ],
        updatedAt: daysAgo(4),
        createdAt: daysAgo(5),
      },
      {
        id: 'b-archived-mig',
        title: 'Drop Legacy v1 Settlement Events Table (#4150 merged)',
        project: 'Legacy Table Cleanup',
        repo: 'settlement-core',
        state: 'done',
        status: 'dismissed',
        summary:
          'Zero reads observed for 14 consecutive days. Migration PR #4150 merged and verified in production; worktree pruned.',
        links: [
          'https://coinbase.ghe.com/cb/settlement-core/pull/4150',
        ],
        linkEntries: [
          { label: 'cb/settlement-core #4150', url: 'https://coinbase.ghe.com/cb/settlement-core/pull/4150' },
        ],
        updates: [
          {
            id: 'bu-5',
            at: daysAgo(5),
            body: 'Merged PR #4150 and cleaned up worker worktree.',
          },
        ],
        updatedAt: daysAgo(5),
        createdAt: daysAgo(7),
      },
    ],
    prs: [
      {
        id: 'pr-4182',
        url: 'https://coinbase.ghe.com/cb/settlement-core/pull/4182',
        host: 'coinbase.ghe.com',
        owner: 'cb',
        repo: 'settlement-core',
        number: 4182,
        title: 'fix(settlement): acquire xact advisory lock before webhook dedupe check',
        state: 'open',
        headSha: '9f3a12e8c4410d2a',
        headRefName: 'fix/webhook-idempotency',
        baseRefName: 'main',
        reviewDecision: 'review_required',
        reviewChecks: [
          { name: 'Heimdall', status: 'pending' },
          { name: 'Mandatory Control Review', status: 'approved' },
        ],
        ciState: 'success',
        sourceSessionId: WORKER_LEDGER_ID,
        dismissed: false,
        updatedAt: minsAgo(5),
        reviews: review4182,
        astra: review4182,
      },
      {
        id: 'pr-914',
        url: 'https://github.com/eric-cao/toki-preview/pull/914',
        host: 'github.com',
        owner: 'eric-cao',
        repo: 'toki-preview',
        number: 914,
        title: 'feat(scroll): 80ms exponential glide with upward wheel unlock',
        state: 'open',
        headSha: '4d20b81c77a3f011',
        headRefName: 'feat/horological-scroll',
        baseRefName: 'main',
        reviewDecision: 'changes_requested',
        reviewChecks: [],
        ciState: 'failure',
        sourceSessionId: WORKER_ESCAPEMENT_ID,
        dismissed: false,
        updatedAt: minsAgo(2),
        reviews: review914,
        astra: review914,
      },
      {
        id: 'pr-927',
        url: 'https://github.com/eric-cao/toki-preview/pull/927',
        host: 'github.com',
        owner: 'eric-cao',
        repo: 'toki-preview',
        number: 927,
        title: 'feat(bdocs): capture iframe text selections and persist panel width',
        state: 'open',
        headSha: '8c11e40b9132aa04',
        headRefName: 'feat/bdocs-selection',
        baseRefName: 'main',
        reviewDecision: 'approved',
        reviewChecks: [],
        ciState: 'success',
        sourceSessionId: WORKER_BDOCS_ID,
        dismissed: false,
        updatedAt: minsAgo(18),
        reviews: review927,
        astra: review927,
      },
      {
        id: 'pr-931',
        url: 'https://github.com/eric-cao/toki-preview/pull/931',
        host: 'github.com',
        owner: 'eric-cao',
        repo: 'toki-preview',
        number: 931,
        title: 'wip(code): virtualized 200-line blocks with sticky line links',
        state: 'draft',
        headSha: '5a77f12e0019b77c',
        headRefName: 'wip/code-virtualization',
        baseRefName: 'main',
        reviewDecision: 'review_required',
        reviewChecks: [],
        ciState: 'pending',
        sourceSessionId: WORKER_ESCAPEMENT_ID,
        dismissed: false,
        updatedAt: minsAgo(24),
        reviewSkipped: true,
        reviews: review931,
        astra: review931,
      },
      {
        id: 'pr-4150',
        url: 'https://coinbase.ghe.com/cb/settlement-core/pull/4150',
        host: 'coinbase.ghe.com',
        owner: 'cb',
        repo: 'settlement-core',
        number: 4150,
        title: 'chore(db): drop deprecated v1_settlement_events table',
        state: 'merged',
        headSha: '1c89e33b20fa8901',
        headRefName: 'chore/drop-v1-table',
        baseRefName: 'main',
        reviewDecision: 'approved',
        reviewChecks: [{ name: 'Heimdall', status: 'approved' }],
        ciState: 'success',
        sourceSessionId: WORKER_ARCHIVED_ID,
        dismissed: false,
        updatedAt: minsAgo(320),
      },
      {
        id: 'pr-4108',
        url: 'https://coinbase.ghe.com/cb/settlement-core/pull/4108',
        host: 'coinbase.ghe.com',
        owner: 'cb',
        repo: 'settlement-core',
        number: 4108,
        title: 'experiment(settlement): optimistic dedupe retry queue',
        state: 'closed',
        headSha: '7e21d9a4c3018f00',
        headRefName: 'exp/optimistic-dedupe',
        baseRefName: 'main',
        reviewDecision: 'changes_requested',
        reviewChecks: [],
        ciState: 'failure',
        sourceSessionId: WORKER_LEDGER_ID,
        dismissed: false,
        updatedAt: daysAgo(3),
      },
    ],
    processes: [
      {
        id: 'proc-1',
        pid: 48219,
        sessionId: WORKER_ESCAPEMENT_ID,
        sessionName: 'Escapement Refactor',
        command: 'npx vitest run src/useSmoothScroll.test.ts --reporter=verbose',
        cwd: '/Users/ericcao/dev/agent-console',
        startedAt: minsAgo(2),
        output: ` RUN  v3.1.1 /Users/ericcao/dev/agent-console

 ✓ src/useSmoothScroll.test.ts > snaps immediately on first content arrival (4ms)
 ✓ src/useSmoothScroll.test.ts > glides exponentially with 80ms time constant (18ms)
 ✓ src/useSmoothScroll.test.ts > unlocks immediately on upward wheel deltaY < 0 (3ms)
 ✓ src/useSmoothScroll.test.ts > cancels active glide on touchstart without unpinning (2ms)
 ✓ src/useSmoothScroll.test.ts > preserves scrollTop while hidden and restores on unhide (6ms)
 ⠸ src/useSmoothScroll.test.ts > preserves first-visible-entry anchor on prepend...`,
      },
      {
        id: 'proc-2',
        pid: 47904,
        sessionId: WORKER_BDOCS_ID,
        sessionName: 'Bdocs Indexer',
        command: 'node scripts/check-links.mjs --watch',
        cwd: '/Users/ericcao/dev/payment-gateway',
        startedAt: minsAgo(19),
        output: '',
      },
    ],
    usage: {
      ready: true,
      todayUsd: 14.82,
      todayTokens: 3_420_500,
      entries: [
        { sessionId: MANAGER_ID, sessionName: 'Chronos Manager', isManager: true, spendUsd: 6.48, tokens: 1_190_000 },
        { sessionId: WORKER_ESCAPEMENT_ID, sessionName: 'Escapement Refactor', spendUsd: 3.94, tokens: 980_200 },
        { sessionId: WORKER_LEDGER_ID, sessionName: 'Ledger Sync Worker', spendUsd: 2.61, tokens: 712_400 },
        { sessionId: WORKER_ASTRA_ID, sessionName: 'Astra Review — #4182', spendUsd: 1.42, tokens: 408_900 },
        { sessionId: WORKER_BDOCS_ID, sessionName: 'Bdocs Indexer', spendUsd: 0.37, tokens: 129_000 },
      ],
    },
    nextMeeting: {
      title: 'Settlement Infra Weekly Sync',
      startAt: minsAhead(25),
      endAt: minsAhead(55),
      url: 'https://meet.google.com/toki-settlement-sync',
    },
    handoff: {
      active: false,
      step: 1,
      detail: '',
    },
    settings: {
      wakeCap: 8,
      autoContinue: true,
      prReviews: true,
      managerModel: 'anthropic/claude-opus-5-5',
    },
    skills: [
      { name: 'pr-review', description: 'Run multi-reviewer Astra checklist against a pull request' },
      { name: 'triage-ci', description: 'Inspect failing CI logs and spawn a focused fix worker', repo: 'settlement-core' },
      { name: 'handoff-brief', description: 'Summarize open worktrees, PRs, and bulletins for handoff' },
      { name: 'bdocs-rfc', description: 'Draft or update a technical RFC in bdocs.cbhq.net', repo: 'payment-gateway' },
      { name: 'code-audit', description: 'Audit concurrency, lock ordering, and secret redaction', repo: 'agent-console' },
    ],
    selectedCodeRoots: ['agent-console', 'settlement-core', 'payment-gateway'],
    repos: [
      {
        id: 'agent-console',
        name: 'agent-console',
        path: '/Users/ericcao/dev/agent-console',
        branch: 'feat/horological-scroll',
        isGit: true,
        files: [
          {
            path: 'README.md',
            language: 'markdown',
            content: `# Toki — Agent Console

Calm, editorial local console for supervising a **manager** Pi session and its parallel worker sessions.

## Key Shortcuts

- \`Cmd/Ctrl+S\` — Toggle docked / floating hover-drawer sidebar
- \`Cmd/Ctrl+K\` — Focus sidebar session filter
- \`Cmd/Ctrl+F\` — Find in chat or Projects thread (bottom-up)
- \`Cmd/Ctrl+Shift+F\` — Search code across selected repositories
`,
          },
          {
            path: 'package.json',
            language: 'json',
            content: `{
  "name": "agent-console",
  "private": true,
  "version": "1.4.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "typecheck": "tsc --noEmit",
    "build": "vite build"
  }
}
`,
          },
          {
            path: 'src/App.tsx',
            language: 'tsx',
            content: `import React, { useCallback, useEffect, useState } from 'react';
import type { ConsoleState } from '../shared/types.ts';
import { parseCodeHash, codeHash } from '../shared/code.ts';
import { tokiClient } from './api.ts';

const EASTERN_TZ = 'America/New_York';

export function formatEasternClock(date: Date): string {
  return date.toLocaleTimeString('en-US', {
    timeZone: EASTERN_TZ,
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function useMountedProjects(managerSessionId: string, projectsOpen: boolean): boolean {
  const [mountedFor, setMountedFor] = useState<string | null>(null);

  useEffect(() => {
    if (projectsOpen && managerSessionId) {
      setMountedFor(managerSessionId);
    }
  }, [managerSessionId, projectsOpen]);

  return mountedFor === managerSessionId;
}

export function AppShell() {
  const [state, setState] = useState<ConsoleState>(() => tokiClient.getState());
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [bulletinsOpen, setBulletinsOpen] = useState(false);
  const [codeRoute, setCodeRoute] = useState(() => parseCodeHash(window.location.hash));

  useEffect(() => tokiClient.subscribe(setState), []);

  const navigateCode = useCallback((root?: string, path?: string, line?: number) => {
    window.location.hash = codeHash(root, path, line);
  }, []);

  const projectsMounted = useMountedProjects(state.managerId, projectsOpen);

  // Keep the primary chat MessageList mounted so scroll position and expanded folds persist.
  return (
    <main className="main" data-code-open={Boolean(codeRoute)} data-projects-mounted={projectsMounted}>
      <button type="button" onClick={() => setProjectsOpen((v) => !v)}>Projects</button>
      <button type="button" onClick={() => setBulletinsOpen((v) => !v)}>Bulletins</button>
      <button type="button" onClick={() => navigateCode('agent-console', 'src/App.tsx', 42)}>
        Inspect App.tsx:42
      </button>
      {bulletinsOpen ? null : null}
    </main>
  );
}
`,
          },
          {
            path: 'src/useSmoothScroll.ts',
            language: 'typescript',
            content: `import { useCallback, useEffect, useRef, useState } from 'react';

const STICK_THRESHOLD = 80;
const TAU_MS = 80;
const FRAME_CAP_MS = 50;

/**
 * Watchmaker-tuned smooth scroll hook for Toki transcripts.
 * Keeps chat anchored within 80px of the bottom, immediately unlocks on
 * upward wheel or >2px manual upward movement, and glides via 80ms rAF decay.
 */
export function useSmoothScroll(
  containerRef: React.RefObject<HTMLElement | null>,
  depsKey: string,
  contentSignal: number,
) {
  const [isStuck, setIsStuck] = useState(true);
  const stuckRef = useRef(true);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef(0);

  const cancelGlide = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const tick = (now: number) => {
    const node = containerRef.current;
    if (!node || !stuckRef.current) return;
    const dt = Math.min(FRAME_CAP_MS, Math.max(0, now - lastTimeRef.current));
    lastTimeRef.current = now;
    const goal = Math.max(0, node.scrollHeight - node.clientHeight);
    const remaining = goal - node.scrollTop;
    if (remaining <= 0.5) {
      node.scrollTop = goal;
      rafRef.current = null;
      return;
    }
    const alpha = 1 - Math.exp(-dt / TAU_MS);
    node.scrollTop += remaining * alpha;
    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) {
        cancelGlide();
        stuckRef.current = false;
        setIsStuck(false);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: true });
    return () => el.removeEventListener('wheel', onWheel);
  }, [cancelGlide, containerRef, depsKey, contentSignal]);

  return { isStuck, stickThreshold: STICK_THRESHOLD };
}
`,
          },
          {
            path: 'src/codeTheme.ts',
            language: 'typescript',
            content: `export const TOKI_CODE_THEME = {
  name: 'toki-light',
  type: 'light',
  colors: {
    'editor.background': '#f2eee6',
    'editor.foreground': '#1b1a17',
  },
  // Every token achieves >= 4.6:1 contrast on #f2eee6
  palette: {
    comment: '#666a73',
    string: '#6a55c2',
    type: '#005293',
    number: '#92156a',
    keyword: '#a30034',
    func: '#b83e00',
    property: '#5a42b3',
    inserted: '#1a6b32',
  },
} as const;
`,
          },
          {
            path: 'server/loop.ts',
            language: 'typescript',
            content: `// Supervised worker wake loop — batches state transitions & delivers [Console] wakes
export const DEFAULT_WAKE_CAP = 8;
export const WAKE_INTERVAL_MS = 90_000;

export interface WakeTransition {
  sessionId: string;
  sessionName: string;
  from: string;
  to: string;
  summary: string;
}

export function formatConsoleWake(transitions: WakeTransition[]): string {
  return transitions
    .map((t) => \`[Console] **\${t.sessionName}** (\${t.sessionId.slice(0, 8)}) transitioned \${t.from} -> \${t.to}: \${t.summary}\`)
    .join('\\n');
}
`,
          },
        ],
      },
      {
        id: 'settlement-core',
        name: 'settlement-core',
        path: '/Users/ericcao/dev/settlement-core',
        branch: 'fix/webhook-idempotency',
        isGit: true,
        files: [
          {
            path: 'README.md',
            language: 'markdown',
            content: `# Settlement Core

Ledger credit execution and idempotent webhook ingestion service.

## Running Race Tests

\`\`\`bash
go test ./internal/settlement/... -run TestWebhookIdempotencyReplay -count=1 -race
\`\`\`
`,
          },
          {
            path: 'internal/settlement/webhook_handler.go',
            language: 'go',
            content: `package settlement

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"
	"time"
)

const webhookTimeout = 15 * time.Second

type WebhookEvent struct {
	IdempotencyKey string
	LedgerID       string
	AmountMinor    int64
	Currency       string
}

func advisoryLockKey(key string) int64 {
	sum := sha256.Sum256([]byte("settlement:webhook:" + key))
	return int64(binary.BigEndian.Uint64(sum[:8]))
}

// ProcessWebhook ensures concurrent webhook deliveries serialize on the
// transaction-scoped advisory lock BEFORE inspecting the dedupe table.
func (h *Handler) ProcessWebhook(ctx context.Context, ev WebhookEvent) error {
	ctx, cancel := context.WithTimeout(ctx, webhookTimeout)
	defer cancel()

	tx, err := h.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback()

	// Acquire xact lock first to prevent TOCTOU double-credit races
	if _, err := tx.ExecContext(ctx, "SELECT pg_advisory_xact_lock($1)", advisoryLockKey(ev.IdempotencyKey)); err != nil {
		return fmt.Errorf("acquire advisory lock: %w", err)
	}

	var exists bool
	if err := tx.QueryRowContext(
		ctx,
		"SELECT EXISTS(SELECT 1 FROM webhook_dedupe WHERE idempotency_key = $1)",
		ev.IdempotencyKey,
	).Scan(&exists); err != nil {
		return fmt.Errorf("lookup dedupe key: %w", err)
	}
	if exists {
		return nil
	}

	if err := h.applyCreditTx(ctx, tx, ev); err != nil {
		return err
	}
	return tx.Commit()
}
`,
          },
        ],
      },
      {
        id: 'payment-gateway',
        name: 'payment-gateway',
        path: '/Users/ericcao/dev/payment-gateway',
        branch: 'chore/bdocs-toc-links',
        isGit: true,
        files: [
          {
            path: 'config/failover.yaml',
            language: 'yaml',
            content: `failover:
  primary_region: us-east-1
  secondary_region: us-west-2
  health_check_interval_ms: 2500
  circuit_breaker:
    error_rate_threshold: 0.025
    min_requests: 200
    cooldown_seconds: 120
`,
          },
        ],
      },
    ],
    bdocs: {
      'toki-architecture-rfc': {
        slug: 'toki-architecture-rfc',
        version: 7,
        latestVersion: 7,
        url: 'https://bdocs.cbhq.net/d/toki-architecture-rfc/v/7',
        title: 'Toki — Horological Console Architecture RFC',
        author: 'Eric Cao',
        updatedAt: minsAgo(180),
        markdown: `## Mental Model

Toki (**時**, Japanese for *time*) is a calm, high-signal local web console for supervising one **manager** agent while it orchestrates parallel **worker** sessions across local Git worktrees.

### Design Principles

1. **Warm Editorial Craft:** Surfaces use paper tones (\`#fbf9f5\`, \`#f2eee6\`) paired with deep indigo (\`#3f4799\`) and horological line engravings. Worker colors are reserved strictly for badges, split bars, and artwork—never prose.
2. **Folding Choreography:** Console wakes and routine manager coordination collapse into compact 28px rows and consecutive runs, keeping the primary conversation calm and scannable.
3. **Paced Stream Reveal:** Incoming SSE drafts drain smoothly at an 80ms exponential time constant with a 60 cps floor and word-boundary snapping so prose reads like ink settling onto paper.

### Cross-References

- Related RFC: https://bdocs.cbhq.net/d/settlement-idempotency/v/3
- Active Scroll PR: https://github.com/eric-cao/toki-preview/pull/914`,
        html: `<article>
  <h1>Toki — Horological Console Architecture RFC</h1>
  <p>Toki (<strong>時</strong>, Japanese for <em>time</em>) is a calm, high-signal local web console for supervising one <strong>manager</strong> agent while it orchestrates parallel <strong>worker</strong> sessions across local Git worktrees.</p>
  <h2>Design Principles</h2>
  <ol>
    <li><strong>Warm Editorial Craft:</strong> Surfaces use paper tones (<code>#fbf9f5</code>, <code>#f2eee6</code>) paired with deep indigo (<code>#3f4799</code>) and horological line engravings.</li>
    <li><strong>Folding Choreography:</strong> Console wakes and routine manager coordination collapse into compact rows and joined tool runs.</li>
    <li><strong>Paced Stream Reveal:</strong> Incoming SSE drafts drain smoothly at an 80ms exponential time constant with word-boundary snapping.</li>
  </ol>
  <h2>Cross-References</h2>
  <ul>
    <li>Internal bdocs link: <a href="https://bdocs.cbhq.net/d/settlement-idempotency/v/3">RFC: Transaction-Scoped Advisory Locks (v3)</a></li>
    <li>External PR link: <a href="https://github.com/eric-cao/toki-preview/pull/914">eric-cao/toki-preview #914</a></li>
  </ul>
</article>`,
      },
      'settlement-idempotency': {
        slug: 'settlement-idempotency',
        version: 3,
        latestVersion: 3,
        url: 'https://bdocs.cbhq.net/d/settlement-idempotency/v/3',
        title: 'RFC: Transaction-Scoped Advisory Locks for Webhook Idempotency',
        author: 'Settlement Core Team',
        updatedAt: minsAgo(420),
        markdown: `## Problem Statement

Under burst retry storms, two pods receiving identical webhook payloads can both observe \`EXISTS = false\` on \`webhook_dedupe\` before either commits, causing transient unique-constraint errors and alert noise.

## Proposed Fix

Hash \`settlement:webhook:<idempotency_key>\` to a signed 64-bit integer and call \`pg_advisory_xact_lock\` as the **first** statement inside the settlement transaction.

- Lock automatically releases on \`COMMIT\` or \`ROLLBACK\`.
- Zero extra rows written to Postgres during lock acquisition.
- Canary target: \`p99\` lock wait under \`4ms\`.`,
        html: `<article>
  <h1>RFC: Transaction-Scoped Advisory Locks for Webhook Idempotency</h1>
  <h2>Problem Statement</h2>
  <p>Under burst retry storms, two pods receiving identical webhook payloads can both observe <code>EXISTS = false</code> on <code>webhook_dedupe</code> before either commits, causing transient unique-constraint errors and alert noise.</p>
  <h2>Proposed Fix</h2>
  <p>Hash <code>settlement:webhook:&lt;idempotency_key&gt;</code> to a signed 64-bit integer and call <code>pg_advisory_xact_lock</code> as the <strong>first</strong> statement inside the settlement transaction.</p>
  <ul>
    <li>Lock automatically releases on <code>COMMIT</code> or <code>ROLLBACK</code>.</li>
    <li>Canary target: <code>p99</code> lock wait under <code>4ms</code>.</li>
    <li>See also <a href="https://bdocs.cbhq.net/d/payment-gateway-failover/v/2">Payment Gateway Regional Failover Runbook</a> and <a href="https://coinbase.ghe.com/cb/settlement-core/pull/4182">PR #4182</a>.</li>
  </ul>
</article>`,
      },
      'payment-gateway-failover': {
        slug: 'payment-gateway-failover',
        version: 2,
        latestVersion: 2,
        url: 'https://bdocs.cbhq.net/d/payment-gateway-failover/v/2',
        title: 'Payment Gateway Regional Failover Runbook',
        author: 'Infra Reliability',
        updatedAt: minsAgo(600),
        markdown: `## Regional Failover Checklist

1. Confirm elevated 5xx rate exceeds \`2.5%\` across at least \`200\` requests in \`us-east-1\`.
2. Shift Route53 weighted records from \`100/0\` to \`0/100\` toward \`us-west-2\`.
3. Monitor settlement queue lag and verify idempotent webhook replay drains cleanly.`,
        html: `<article>
  <h1>Payment Gateway Regional Failover Runbook</h1>
  <ol>
    <li>Confirm elevated 5xx rate exceeds <code>2.5%</code> across at least <code>200</code> requests in <code>us-east-1</code>.</li>
    <li>Shift Route53 weighted records from <code>100/0</code> to <code>0/100</code> toward <code>us-west-2</code>.</li>
    <li>Verify idempotent replay per <a href="https://bdocs.cbhq.net/d/settlement-idempotency/v/3">Settlement Idempotency RFC</a>.</li>
  </ol>
</article>`,
      },
    },
  };
}
