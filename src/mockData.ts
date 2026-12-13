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
        status: 'done',
        durationMs: 410,
      },
    ],
    at: minsAgo(145),
    project: 'Toki Console',
  },
];

export function createInitialState(): ConsoleState {
  return {
    connected: true,
    toshiConnected: false,
    managerId: MANAGER_ID,
    sessions: [
      {
        id: MANAGER_ID,
        name: 'Chronos Manager',
        isManager: true,
        agent: 'pi',
        renderer: 'pi-native',
        model: 'anthropic/claude-opus-5-5',
        thinking: null,
        repo: '/Users/ericcao/dev',
        repoName: 'dev',
        branch: 'main',
        state: 'idle',
        supervised: true,
        done: false,
        archived: false,
        stepText: 'Coordinating 3 active workers across Toki & Settlement',
        updatedAt: minsAgo(2),
        pluginControls: { canInterrupt: true, canForceSend: true, canSetModel: true },
      },
      {
        id: WORKER_LEDGER_ID,
        name: 'Ledger Sync Worker',
        agent: 'pi',
        renderer: 'pi-native',
        model: 'cbhq-openai/gpt-6.1-sol',
        thinking: 'medium',
        repo: '/Users/ericcao/dev/settlement-core',
        repoName: 'settlement-core',
        branch: 'fix/webhook-idempotency',
        state: 'needs_attention',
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
        },
        pluginControls: { canInterrupt: true, canForceSend: true, canSetModel: true },
      },
      {
        id: WORKER_ESCAPEMENT_ID,
        name: 'Escapement Refactor',
        agent: 'pi',
        renderer: 'pi-native',
        model: 'cbhq-openai/gpt-6.1-sol',
        thinking: 'medium',
        repo: '/Users/ericcao/dev/agent-console',
        repoName: 'agent-console',
        branch: 'feat/horological-scroll',
        state: 'working',
        supervised: true,
        done: false,
        archived: false,
        stepText: 'Verifying 80ms rAF scroll glide and earlier-page offset anchoring in MessageList.tsx',
        updatedAt: minsAgo(1),
        pluginControls: { canInterrupt: true, canForceSend: true, canSetModel: true },
      },
      {
        id: WORKER_ASTRA_ID,
        name: 'Astra Review — #4182',
        agent: 'pi',
        renderer: 'pi-native',
        model: 'cbhq-openai/gpt-6.2-astra',
        thinking: 'high',
        repo: '/Users/ericcao/dev/settlement-core',
        repoName: 'settlement-core',
        branch: 'review/pr-4182',
        state: 'done',
        supervised: true,
        done: true,
        archived: false,
        stepText: 'Submitted round 2 review-findings (0 blockers, 1 major, 2 minor)',
        updatedAt: minsAgo(14),
        pluginControls: { canInterrupt: true, canForceSend: true, canSetModel: true },
      },
      {
        id: WORKER_BDOCS_ID,
        name: 'Bdocs Indexer',
        agent: 'pi',
        renderer: 'pi-native',
        model: 'cbhq-google/gemini-4-hydrogen',
        thinking: 'high',
        repo: '/Users/ericcao/dev/payment-gateway',
        repoName: 'payment-gateway',
        branch: 'chore/bdocs-toc-links',
        state: 'idle',
        supervised: false,
        done: false,
        archived: false,
        stepText: 'Updated cross-reference anchors in payment-gateway RFC',
        updatedAt: minsAgo(36),
        pluginControls: { canInterrupt: true, canForceSend: true, canSetModel: true },
      },
      {
        id: WORKER_ARCHIVED_ID,
        name: 'Old Migration Cleanup',
        agent: 'claude',
        renderer: 'terminal',
        model: 'anthropic/claude-opus-5-5',
        repo: '/Users/ericcao/dev/settlement-core',
        repoName: 'settlement-core',
        branch: 'chore/drop-v1-table',
        state: 'done',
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
          thinking: 'Summarize Bdocs Indexer verification pass on the failover runbook.',
          text: `for-eric
**Bdocs Indexer** (d409a882) finished auditing the regional failover checklist in https://bdocs.cbhq.net/d/payment-gateway-failover and confirmed all Route53 weight thresholds match \`config/failover.yaml\`.

- Primary region \`us-east-1\` health interval remains \`2500ms\` with a \`2.5%\` circuit-breaker threshold across \`200\` requests.
- Zero broken section anchors remain; the bulletin is marked *looks finished* whenever you want to close it out.`,
          at: minsAgo(48),
        },
        {
          id: 'msg-other-1',
          role: 'assistant',
          author: 'Manager',
          thinking: 'Clarify transaction rollback behavior for Eric when concurrent approvals race.',
          text: `for-eric
Processing a webhook credit writes to the ledger and dedupe tables inside a single Postgres transaction, but acquiring \`pg_advisory_xact_lock\` *before* the \`EXISTS\` check is what closes the race window. If a concurrent retry arrives while the first transaction is still open, Postgres serializes the second reader until \`COMMIT\` or \`ROLLBACK\` releases the lock—preventing duplicate credit entries without requiring extra retry rows.`,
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
          id: 'msg-asst-1',
          role: 'assistant',
          author: 'Manager',
          project: 'Toki Console',
          thinking:
            'Synthesize both active tracks cleanly for Eric: smooth scroll glide status in agent-console and PR #4182 lock-ordering fix in settlement-core.',
          tools: [
            {
              id: 'tc-main-1',
              name: 'read_file',
              input: { path: '/Users/ericcao/dev/agent-console/src/useSmoothScroll.ts' },
              output: 'Read 114 lines (80ms TAU_MS, 80px STICK_THRESHOLD)',
              status: 'done',
              durationMs: 62,
            },
          ],
          text: `for-eric
Both active tracks are converging cleanly—here is where things stand:

- **Toki Console:** https://github.com/eric-cao/toki-preview/pull/914 is green locally. Worker a7c4e901 finished the \`80ms\` exponential scroll glide in /Users/ericcao/dev/agent-console/src/useSmoothScroll.ts:24-48 and is running final anchor verification. Architecture notes live in https://bdocs.cbhq.net/d/toki-architecture-rfc.
- **Settlement Reliability:** https://coinbase.ghe.com/cb/settlement-core/pull/4182 has all deterministic checks green and cleared round 2 of Astra review with zero blockers. One major lock-ordering note was caught: the dedupe lookup previously ran ahead of \`pg_advisory_xact_lock\`. I sent worker b391d204 to move the advisory lock to the first statement inside the transaction and queue \`go test -race\`.`,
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
          thinking:
            'Verify the diff on #4182 and confirm live check states before reporting back to Eric.',
          tools: [
            {
              id: 'tc-main-2',
              name: 'gh_pr_status',
              input: { url: 'https://coinbase.ghe.com/cb/settlement-core/pull/4182' },
              output: 'OPEN · CI SUCCESS · Heimdall Pending · Mandatory Control Review Approved',
              status: 'done',
              durationMs: 318,
            },
          ],
          text: `for-eric
I verified the fix on https://coinbase.ghe.com/cb/settlement-core/pull/4182 (\`9f3a12e\`): concurrent webhook retries now serialize cleanly on the transaction-scoped advisory lock before touching \`webhook_dedupe\`, and \`Mandatory Control Review\` already cleared while Heimdall finishes.

Worker b391d204 is paused only on your shell approval to run \`go test -race\`, and https://github.com/eric-cao/toki-preview/pull/914 remains untouched on its own branch.`,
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
          text: 'Skipped Astra re-run on #4182 (`9f3a12e`) until `-race` replay passes; updated the Settlement Reliability bulletin and linked the canary rollout questions.',
          tools: [
            {
              id: 'tc-fold-1',
              name: 'mux_write_to_session',
              input: { session: 'b391d204', message: 'Hold on Eric approval for -race replay' },
              output: 'Delivered to b391d204',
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
          thinking: 'Check current scroll threshold and wheel listeners before modifying the rAF loop.',
          tools: [
            {
              id: 'w1-t1',
              name: 'read_file',
              input: { path: '/Users/ericcao/dev/agent-console/src/useSmoothScroll.ts' },
              output: 'Loaded src/useSmoothScroll.ts (114 lines)',
              status: 'done',
              durationMs: 44,
            },
            {
              id: 'w1-t2',
              name: 'edit_file',
              input: { path: '/Users/ericcao/dev/agent-console/src/useSmoothScroll.ts' },
              output: 'Updated TAU_MS = 80, SNAP_EPS = 0.5, and wheel unlock handler.',
              status: 'done',
              durationMs: 120,
            },
            {
              id: 'w1-t3',
              name: 'bash',
              input: { command: 'npx vitest run src/useSmoothScroll.test.ts' },
              output: 'Running 8 specs...',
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
          tools: [
            {
              id: 'w2-t1',
              name: 'edit_file',
              input: { path: '/Users/ericcao/dev/settlement-core/internal/settlement/webhook_handler.go' },
              output: 'Moved pg_advisory_xact_lock ahead of dedupe SELECT.',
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
          text: 'Refreshed section anchors in https://bdocs.cbhq.net/d/payment-gateway-failover and verified zero broken links.',
          at: minsAgo(36),
        },
      ],
      [WORKER_ARCHIVED_ID]: [
        {
          id: 'w5-m1',
          role: 'assistant',
          author: 'Old Migration Cleanup',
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
        question: 'How should we stage the webhook idempotency rollout once #4182 merges?',
        context: 'Canary pods process ~4% of US retail settlement traffic and expose full Prometheus lock-wait histograms.',
        multiSelect: false,
        options: [
          {
            label: 'Canary 10% for 2 hours, then full rollout',
            detail: 'Lets us confirm p99 lock-wait stays below 4ms before shifting primary traffic.',
            recommended: true,
          },
          {
            label: 'Shadow-write mode for 24 hours',
            detail: 'Zero customer impact, but delays cleanup of the legacy dedupe index by a day.',
          },
          {
            label: 'Immediate 100% rollout behind feature flag',
            detail: 'Fastest path; instant kill-switch via LaunchDarkly if contention spikes.',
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
        question: 'Which alert channels should receive canary lock-wait anomalies?',
        context: 'Applies to the 2-hour canary soak window.',
        multiSelect: true,
        options: [
          { label: '#settlement-oncall Slack channel', recommended: true },
          { label: 'PagerDuty low-urgency queue' },
          { label: 'Toki bulletin digest only' },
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
        status: 'answered',
        answer: 'Archive and prune worktree',
        createdAt: hoursAgo(6),
        closedAt: hoursAgo(5),
      },
    ],
    bulletins: [
      {
        id: 'b-settlement-4182',
        title: 'Settlement Webhook Idempotency: #4182 lock-ordering fix & race verification',
        project: 'Settlement Reliability',
        repo: 'settlement-core',
        state: 'needs_eric',
        status: 'active',
        summary:
          'PR #4182 now acquires a transaction-scoped Postgres advisory lock before reading `webhook_dedupe`, eliminating duplicate-credit races under retry storms. Round 2 Astra review passed with zero blockers; waiting on `-race` test approval and canary rollout sign-off.',
        links: [
          { label: 'cb/settlement-core #4182', url: 'https://coinbase.ghe.com/cb/settlement-core/pull/4182' },
          { label: 'RFC: Idempotent Webhooks', url: 'https://bdocs.cbhq.net/d/settlement-idempotency' },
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
      },
      {
        id: 'b-toki-scroll',
        title: 'Toki Horological Scroll Glide & Stream Pacing (#914)',
        project: 'Toki Console',
        repo: 'agent-console',
        state: 'in_progress',
        status: 'active',
        summary:
          'Refining the 80ms exponential smooth-scroll glide and word-snapped streaming reveal so live manager answers settle without layout jank or reparsing completed Markdown blocks.',
        links: [
          { label: 'eric-cao/toki-preview #914', url: 'https://github.com/eric-cao/toki-preview/pull/914' },
          { label: 'bdocs: Toki Architecture RFC', url: 'https://bdocs.cbhq.net/d/toki-architecture-rfc' },
        ],
        updates: [
          {
            id: 'bu-3',
            at: daysAgo(2),
            body: 'Worker a7c4e901 implemented 10-character lookahead word-boundary snapping in `useStreamReveal.ts` and verified surrogate-pair safety across https://github.com/eric-cao/toki-preview/pull/914.',
          },
        ],
        updatedAt: daysAgo(2),
      },
      {
        id: 'b-gateway-failover',
        title: 'Payment Gateway Regional Failover Runbook & Anchor Audit',
        project: 'Gateway Failover',
        repo: 'payment-gateway',
        state: 'in_progress',
        status: 'active',
        looksFinished: true,
        summary:
          'All cross-region DNS weight switches and circuit-breaker thresholds are verified and documented in bdocs. Ready to close once you glance over the final checklist.',
        links: [
          { label: 'bdocs: Gateway Failover', url: 'https://bdocs.cbhq.net/d/payment-gateway-failover' },
        ],
        updates: [
          {
            id: 'bu-4',
            at: daysAgo(4),
            body: 'Worker d409a882 updated runbook anchors in https://bdocs.cbhq.net/d/payment-gateway-failover and verified zero dead references across 14 sub-sections.',
          },
        ],
        updatedAt: daysAgo(4),
      },
      {
        id: 'b-archived-mig',
        title: 'Drop Legacy v1 Settlement Events Table (#4150 merged)',
        project: 'Legacy Table Cleanup',
        repo: 'settlement-core',
        state: 'done',
        status: 'active',
        summary: 'Zero reads observed for 14 consecutive days. Migration PR #4150 merged and verified in production.',
        links: [
          { label: 'cb/settlement-core #4150', url: 'https://coinbase.ghe.com/cb/settlement-core/pull/4150' },
        ],
        updates: [
          {
            id: 'bu-5',
            at: daysAgo(5),
            body: 'Merged and cleaned up worker worktree.',
          },
        ],
        updatedAt: daysAgo(5),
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
        state: 'OPEN',
        headSha: '9f3a12e8c4410d2a',
        headRefName: 'fix/webhook-idempotency',
        baseRefName: 'main',
        reviewDecision: 'REVIEW_REQUIRED',
        reviewChecks: [
          { name: 'Heimdall', status: 'pending' },
          { name: 'Mandatory Control Review', status: 'approved' },
        ],
        ciState: 'SUCCESS',
        sourceSessionId: WORKER_LEDGER_ID,
        dismissed: false,
        updatedAt: minsAgo(5),
        astra: {
          headSha: '9f3a12e',
          completed: 2,
          total: 2,
          blockers: 0,
          majors: 1,
          minors: 2,
          failures: 0,
          reviewers: [
            { name: 'Astra Review — #4182', sessionId: WORKER_ASTRA_ID, status: 'done' },
          ],
        },
      },
      {
        id: 'pr-914',
        url: 'https://github.com/eric-cao/toki-preview/pull/914',
        host: 'github.com',
        owner: 'eric-cao',
        repo: 'toki-preview',
        number: 914,
        title: 'feat(scroll): 80ms exponential glide with upward wheel unlock',
        state: 'DRAFT',
        headSha: '4d20b81c77a3f011',
        headRefName: 'feat/horological-scroll',
        baseRefName: 'main',
        reviewDecision: 'REVIEW_REQUIRED',
        reviewChecks: [],
        ciState: 'PENDING',
        sourceSessionId: WORKER_ESCAPEMENT_ID,
        dismissed: false,
        updatedAt: minsAgo(2),
      },
      {
        id: 'pr-4150',
        url: 'https://coinbase.ghe.com/cb/settlement-core/pull/4150',
        host: 'coinbase.ghe.com',
        owner: 'cb',
        repo: 'settlement-core',
        number: 4150,
        title: 'chore(db): drop deprecated v1_settlement_events table',
        state: 'MERGED',
        headSha: '1c89e33b20fa8901',
        headRefName: 'chore/drop-v1-table',
        baseRefName: 'main',
        reviewDecision: 'APPROVED',
        reviewChecks: [{ name: 'Heimdall', status: 'approved' }],
        ciState: 'SUCCESS',
        sourceSessionId: WORKER_ARCHIVED_ID,
        dismissed: false,
        updatedAt: minsAgo(320),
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
      },
      {
        id: 'proc-2',
        pid: 47904,
        sessionId: WORKER_BDOCS_ID,
        sessionName: 'Bdocs Indexer',
        command: 'node scripts/check-links.mjs --watch',
        cwd: '/Users/ericcao/dev/payment-gateway',
        startedAt: minsAgo(19),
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
      { name: 'triage-ci', description: 'Inspect failing CI logs and spawn a focused fix worker' },
      { name: 'handoff-brief', description: 'Summarize open worktrees, PRs, and bulletins for handoff' },
      { name: 'bdocs-rfc', description: 'Draft or update a technical RFC in bdocs.cbhq.net' },
      { name: 'code-audit', description: 'Audit concurrency, lock ordering, and secret redaction' },
    ],
    selectedCodeRoots: ['agent-console', 'settlement-core', 'payment-gateway'],
    repos: [
      {
        id: 'agent-console',
        name: 'agent-console',
        path: '/Users/ericcao/dev/agent-console',
        branch: 'feat/horological-scroll',
        files: [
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
  }, [cancelGlide, containerRef]);

  return { isStuck };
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
        files: [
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
        version: 'latest',
        title: 'Toki — Horological Console Architecture RFC',
        author: 'Eric Cao',
        updatedAt: minsAgo(180),
        markdown: `## Mental Model

Toki (**時**, Japanese for *time*) is a calm, high-signal local web console for supervising one **manager** agent while it orchestrates parallel **worker** sessions across local Git worktrees.

### Design Principles

1. **Warm Editorial Craft:** Surfaces use paper tones (\`#fbf9f5\`, \`#f2eee6\`) paired with deep indigo (\`#3f4799\`) and horological line engravings. Worker colors are reserved strictly for badges, split bars, and artwork—never prose.
2. **Folding Choreography:** Console wakes and routine manager coordination collapse into compact 28px rows and consecutive runs, keeping the primary conversation calm and scannable.
3. **Paced Stream Reveal:** Incoming SSE drafts drain smoothly at an 80ms exponential time constant with a 60 cps floor and word-boundary snapping so prose reads like ink settling onto paper.

### Core Contracts

- \`GET /api/events\` — SSE stream carrying global console state snapshots.
- \`GET /api/sessions/:id/stream\` — Per-session transcript & live streaming drafts.
- \`POST /api/questions\` & \`POST /api/bulletins\` — Structured manager-to-user workflows.`,
      },
      'settlement-idempotency': {
        slug: 'settlement-idempotency',
        version: '3',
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
      },
      'payment-gateway-failover': {
        slug: 'payment-gateway-failover',
        version: '2',
        title: 'Payment Gateway Regional Failover Runbook',
        author: 'Infra Reliability',
        updatedAt: minsAgo(600),
        markdown: `## Regional Failover Checklist

1. Confirm elevated 5xx rate exceeds \`2.5%\` across at least \`200\` requests in \`us-east-1\`.
2. Shift Route53 weighted records from \`100/0\` to \`0/100\` toward \`us-west-2\`.
3. Monitor settlement queue lag and verify idempotent webhook replay drains cleanly.`,
      },
    },
  };
}
