export type {
  CodeFileResponse,
  CodeRootInfo,
  CodeRoute,
  CodeSearchMatch,
  CodeSearchMode,
  CodeSearchQueryMode,
  CodeSearchResult,
  CodeTreeEntry,
} from './code.ts';

export type {
  AgentControlKind,
  AgentToolInput,
  HtmlRenderInput,
  McpIdentity,
} from './toolCalls.ts';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const BADGE_COLORS = ['clay', 'sage', 'ochre', 'plum', 'teal'] as const;
export const BADGE_HOURS = [3, 5, 6, 7, 9, 11] as const;

export type BadgeColor = (typeof BADGE_COLORS)[number] | 'indigo';
export type BadgeHour = (typeof BADGE_HOURS)[number] | 1;

export type SessionLifecycle = 'working' | 'needs_attention' | 'idle' | 'done' | 'error';
export type AgentKind = 'pi' | 'claude' | 'cursor' | 'opencode';
export type AttentionReason = 'prompt' | 'question' | 'error' | 'message';

export interface ApprovalLivePrompt {
  title: string;
  text?: string;
  options?: string[];
}

export interface ApprovalPrompt {
  id: string;
  command: string;
  at: string;
  toshiUrl: string;
  live?: ApprovalLivePrompt;
}

export interface PluginControls {
  canInterrupt: boolean;
  canForceSend: boolean;
  canSetModel: boolean;
}

export interface SessionInfo {
  id: string;
  sessionId?: string;
  name: string;
  isManager?: boolean;
  agent: AgentKind;
  renderer?: 'pi-native' | 'terminal';
  model: string;
  thinking?: string | null;
  repo: string;
  repoName: string;
  branch?: string;
  worktree?: boolean;
  cwd?: string;
  state: SessionLifecycle;
  lifecycle?: SessionLifecycle;
  attentionReason?: AttentionReason;
  compacting?: boolean;
  supervised: boolean;
  done: boolean;
  archived: boolean;
  stepText?: string;
  updatedAt: string;
  approval?: ApprovalPrompt;
  pluginControls?: PluginControls;
}

export type AgentView = SessionInfo;
export type AgentSession = AgentView;

export type ToolCallStatus = 'running' | 'done' | 'error';

export interface ToolCallRecord {
  id: string;
  name: string;
  input: Record<string, unknown>;
  output?: string | null;
  result?: string | null;
  truncated?: boolean;
  fullInput?: Record<string, unknown>;
  fullOutput?: string | null;
  status: ToolCallStatus;
  isError?: boolean;
  startedAt?: string;
  durationMs?: number;
}

export type TranscriptRole = 'user' | 'assistant' | 'system';
export type TranscriptKind = 'normal' | 'console' | 'agent' | 'compaction' | 'answer';

export interface TranscriptImage {
  name: string;
  url: string;
  path?: string;
}

export type TranscriptBlock =
  | { type: 'text'; text: string }
  | { type: 'thinking'; thinking: string }
  | { type: 'tool'; tool: ToolCallRecord };

export interface TranscriptMessage {
  id?: string;
  role: TranscriptRole;
  author?: string;
  authorSessionId?: string;
  kind?: TranscriptKind;
  text: string;
  thinking?: string;
  tools?: ToolCallRecord[];
  blocks?: TranscriptBlock[];
  images?: TranscriptImage[];
  imagePaths?: string[];
  at: string;
  collapsed?: boolean;
  failed?: boolean;
  project?: string;
  htmlRender?: string;
  stopReason?: string;
}

export type PendingMessageState = 'queued' | 'sending' | 'missing';

export interface PendingMessageView {
  id: number | string;
  sessionId: string;
  text: string;
  images?: TranscriptImage[];
  imagePaths?: string[];
  sentAt: string;
  state: PendingMessageState;
  status?: PendingMessageState;
}

export type PendingMessage = PendingMessageView;

export interface BtwAnswer {
  id: string;
  question: string;
  answer: string;
  streaming: boolean;
  at: string;
  error?: string;
}

export type QuestionStatus =
  | 'open'
  | 'answered'
  | 'dismissed'
  | 'withdrawn'
  | 'superseded'
  | 'replaced';

export interface QuestionOption {
  label: string;
  detail?: string;
  recommended?: boolean;
}

export interface QuestionView {
  key: string;
  id: string;
  groupKey: string;
  bulletinId?: string;
  question: string;
  context?: string;
  multiSelect?: boolean;
  reopen?: boolean;
  options: QuestionOption[];
  status: QuestionStatus;
  answer?: string | string[];
  note?: string;
  createdAt: string;
  closedAt?: string;
}

export type Question = QuestionView;

export type BulletinState = 'needs-eric' | 'in-progress' | 'done';
export type BulletinStatus = 'active' | 'dismissed';

export interface BulletinUpdate {
  id: string;
  at: string;
  body: string;
  imagePaths?: string[];
}

export interface BulletinLink {
  label: string;
  url: string;
}

export interface BulletinView {
  id: string;
  title: string;
  project?: string;
  repo?: string;
  state: BulletinState;
  status: BulletinStatus;
  looksFinished?: boolean;
  summary: string;
  body?: string;
  links: string[];
  linkEntries?: BulletinLink[];
  imagePaths?: string[];
  updates: BulletinUpdate[];
  updatedAt: string;
  createdAt?: string;
  replySent?: boolean;
}

export type Bulletin = BulletinView;

export type PrState = 'open' | 'draft' | 'merged' | 'closed';
export type PrReviewDecision = 'approved' | 'changes_requested' | 'review_required';
export type PrCiState = 'success' | 'pending' | 'failure';

export interface PrReviewCheck {
  name: string;
  status: 'approved' | 'pending' | 'changes_requested';
}

export interface PrReviewer {
  name: string;
  sessionId: string;
  status: 'running' | 'done' | 'error';
}

export interface PrReviewSummary {
  headSha: string;
  completed: number;
  total: number;
  blockers: number;
  majors: number;
  minors: number;
  failed: number;
  skipped?: boolean;
  reviewers: PrReviewer[];
}

export type AstraReviewSummary = PrReviewSummary;

export interface PrView {
  id: string;
  url: string;
  host: string;
  owner: string;
  repo: string;
  number: number;
  title: string;
  state: PrState;
  headSha: string;
  headRefName: string;
  baseRefName: string;
  reviewDecision: PrReviewDecision | null;
  reviewChecks: PrReviewCheck[];
  ciState: PrCiState | null;
  sourceSessionId?: string;
  dismissed: boolean;
  updatedAt: string;
  reviewSkipped?: boolean;
  reviews?: PrReviewSummary | null;
  astra?: PrReviewSummary | null;
}

export type PullRequest = PrView;

export interface ProjectItem {
  id: string;
  title: string;
  repo?: string;
  dismissed?: boolean;
}

export interface RunningProcess {
  id: string;
  pid: number;
  sessionId: string;
  sessionName: string;
  command: string;
  cwd: string;
  startedAt: string;
  output?: string;
}

export interface UsageEntry {
  sessionId: string;
  sessionName: string;
  isManager?: boolean;
  spendUsd: number;
  tokens: number;
}

export interface UsageState {
  ready: boolean;
  todayUsd: number;
  todayTokens: number;
  entries: UsageEntry[];
}

export interface CalendarMeeting {
  title: string;
  startAt: string;
  endAt: string;
  url?: string;
}

export interface HandoffState {
  active: boolean;
  step: 1 | 2 | 3 | 4; // 4 = complete
  detail: string;
  newManagerName?: string;
  error?: string;
}

export interface ConsoleSettings {
  wakeCap: number;
  autoContinue: boolean;
  prReviews: boolean;
  managerModel: string;
}

export interface StreamDraft {
  sessionId: string;
  text: string;
  thinking?: string;
  tools?: ToolCallRecord[];
  blocks?: TranscriptBlock[];
  startedAt: string;
  done?: boolean;
}

export interface SkillEntry {
  name: string;
  description: string;
  repo?: string;
}

export interface CodeFileEntry {
  path: string;
  language: string;
  content: string;
}

export interface CodeRepo {
  id: string;
  name: string;
  path: string;
  branch: string;
  isGit?: boolean;
  files: CodeFileEntry[];
}

export interface BdocDocument {
  slug: string;
  version: number;
  latestVersion?: number;
  url: string;
  title: string;
  author: string;
  updatedAt: string;
  markdown: string;
  html?: string;
}

export interface TextAnchor {
  start: number;
  end: number;
  anchorText: string;
}

export interface InlineComment {
  id: string;
  messageId: string;
  quote: string;
  comment: string;
  anchor?: TextAnchor;
}

export interface SpawnSessionRequest {
  name: string;
  repo?: string;
  model?: string;
  agent: AgentKind;
  prompt: string;
  supervised: boolean;
  worktree?: boolean;
}

export interface ConsoleState<TBulletin = BulletinView> {
  connected: boolean;
  toshiConnected: boolean;
  managerId: string;
  sessions: AgentView[];
  transcripts: Record<string, TranscriptMessage[]>;
  earlierAvailable: Record<string, boolean>;
  streams: Record<string, StreamDraft | undefined>;
  pending: PendingMessageView[];
  btwAnswers: BtwAnswer[];
  questions: QuestionView[];
  bulletins: TBulletin[];
  prs: PrView[];
  projects: ProjectItem[];
  processes: RunningProcess[];
  usage: UsageState;
  nextMeeting?: CalendarMeeting;
  handoff: HandoffState;
  settings: ConsoleSettings;
  availableModels: string[];
  skills: SkillEntry[];
  repos: CodeRepo[];
  selectedCodeRoots: string[];
  bdocs: Record<string, BdocDocument>;
}
