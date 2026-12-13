export type SessionLifecycle = 'working' | 'needs_attention' | 'idle' | 'done' | 'error';

export interface ApprovalPrompt {
  id: string;
  command: string;
  at: string;
  toshiUrl: string;
}

export interface AgentSession {
  id: string;
  name: string;
  isManager?: boolean;
  agent: 'pi' | 'claude' | 'cursor' | 'opencode';
  renderer?: 'pi-native' | 'terminal';
  model: string;
  thinking?: string | null;
  repo: string;
  repoName: string;
  branch?: string;
  state: SessionLifecycle;
  attentionReason?: 'prompt' | 'question' | 'error' | 'message';
  compacting?: boolean;
  supervised: boolean;
  done: boolean;
  archived: boolean;
  stepText?: string;
  updatedAt: string;
  approval?: ApprovalPrompt;
  pluginControls?: {
    canInterrupt: boolean;
    canForceSend: boolean;
    canSetModel: boolean;
  };
}

export interface ToolCallRecord {
  id: string;
  name: string;
  input: Record<string, unknown>;
  output?: string;
  status: 'running' | 'done' | 'error';
  startedAt?: string;
  durationMs?: number;
}

export interface TranscriptMessage {
  id: string;
  role: 'user' | 'assistant';
  author?: string;
  authorSessionId?: string;
  kind?: 'normal' | 'console' | 'agent' | 'compaction' | 'answer';
  text: string;
  thinking?: string;
  tools?: ToolCallRecord[];
  images?: Array<{ name: string; url: string }>;
  at: string;
  collapsed?: boolean;
  failed?: boolean;
  project?: string;
  htmlRender?: string;
}

export interface PendingMessage {
  id: string;
  sessionId: string;
  text: string;
  images?: Array<{ name: string; url: string }>;
  sentAt: string;
  status: 'queued' | 'missing';
}

export interface BtwAnswer {
  id: string;
  question: string;
  answer: string;
  streaming: boolean;
  at: string;
}

export interface QuestionOption {
  label: string;
  detail?: string;
  recommended?: boolean;
}

export interface Question {
  key: string;
  id: string;
  groupKey: string;
  bulletinId?: string;
  question: string;
  context?: string;
  multiSelect?: boolean;
  options: QuestionOption[];
  status: 'open' | 'answered' | 'dismissed' | 'replaced';
  answer?: string | string[];
  note?: string;
  createdAt: string;
  closedAt?: string;
}

export interface BulletinUpdate {
  id: string;
  at: string;
  body: string;
}

export interface Bulletin {
  id: string;
  title: string;
  project?: string;
  repo?: string;
  state: 'needs_eric' | 'in_progress' | 'done';
  status: 'active' | 'dismissed';
  looksFinished?: boolean;
  summary: string;
  links: Array<{ label: string; url: string }>;
  updates: BulletinUpdate[];
  updatedAt: string;
}

export interface PrReviewCheck {
  name: string;
  status: 'approved' | 'pending' | 'changes_requested';
}

export interface AstraReviewSummary {
  headSha: string;
  completed: number;
  total: number;
  blockers: number;
  majors: number;
  minors: number;
  failures: number;
  skipped?: boolean;
  reviewers: Array<{
    name: string;
    sessionId: string;
    status: 'running' | 'done' | 'error';
  }>;
}

export interface PullRequest {
  id: string;
  url: string;
  host: string;
  owner: string;
  repo: string;
  number: number;
  title: string;
  state: 'OPEN' | 'DRAFT' | 'MERGED' | 'CLOSED';
  headSha: string;
  headRefName: string;
  baseRefName: string;
  reviewDecision: 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED';
  reviewChecks: PrReviewCheck[];
  ciState: 'SUCCESS' | 'PENDING' | 'FAILURE';
  sourceSessionId?: string;
  dismissed: boolean;
  updatedAt: string;
  astra?: AstraReviewSummary;
}

export interface ProjectItem {
  id: string;
  title: string;
  repo?: string;
}

export interface RunningProcess {
  id: string;
  pid: number;
  sessionId: string;
  sessionName: string;
  command: string;
  cwd: string;
  startedAt: string;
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
  files: CodeFileEntry[];
}

export interface BdocDocument {
  slug: string;
  version: string;
  title: string;
  author: string;
  updatedAt: string;
  markdown: string;
}

export interface InlineComment {
  id: string;
  messageId: string;
  quote: string;
  comment: string;
}

export interface ConsoleState {
  connected: boolean;
  toshiConnected: boolean;
  managerId: string;
  sessions: AgentSession[];
  transcripts: Record<string, TranscriptMessage[]>;
  earlierAvailable: Record<string, boolean>;
  streams: Record<string, StreamDraft | undefined>;
  pending: PendingMessage[];
  btwAnswers: BtwAnswer[];
  questions: Question[];
  bulletins: Bulletin[];
  prs: PullRequest[];
  projects: ProjectItem[];
  processes: RunningProcess[];
  usage: UsageState;
  nextMeeting?: CalendarMeeting;
  handoff: HandoffState;
  settings: ConsoleSettings;
  skills: SkillEntry[];
  repos: CodeRepo[];
  selectedCodeRoots: string[];
  bdocs: Record<string, BdocDocument>;
}
