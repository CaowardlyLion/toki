import type { QuestionOption, QuestionView } from './types.ts';

export interface ParsedQuestionBlock {
  kind?: 'question';
  id?: string;
  bulletinId?: string;
  multiSelect?: boolean;
  reopen?: boolean;
  question: string;
  context?: string;
  options: QuestionOption[];
}

export interface ParsedQuestionWithdrawal {
  kind: 'withdraw';
  ids: string[];
  reason?: string;
}

export type ParsedQuestionDirective = ParsedQuestionBlock | ParsedQuestionWithdrawal;

export type QuestionMessageSegment =
  | { type: 'text'; text: string }
  | { type: 'question'; raw: string; parsed: ParsedQuestionBlock }
  | { type: 'withdraw'; raw: string; parsed: ParsedQuestionWithdrawal };

export interface QuestionAnswerInput {
  question: Pick<QuestionView, 'id' | 'question' | 'multiSelect'>;
  option: string | string[];
  note?: string;
}

function decodeJsonField(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === 'string') return parsed;
    } catch {
      // Fall back to literal value if not valid JSON string
    }
  }
  return trimmed;
}

function parseBool(raw: string): boolean {
  const clean = decodeJsonField(raw).toLowerCase();
  return clean === 'true' || clean === 'yes' || clean === '1';
}

function normalizeOptions(rawOptions: QuestionOption[]): QuestionOption[] | null {
  const cleaned: QuestionOption[] = [];
  const seenLabels = new Set<string>();
  let sawRecommended = false;

  for (const opt of rawOptions) {
    const label = opt.label.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (seenLabels.has(key)) return null;
    seenLabels.add(key);

    let recommended = Boolean(opt.recommended);
    if (recommended) {
      if (sawRecommended) {
        recommended = false;
      } else {
        sawRecommended = true;
      }
    }

    const detail = opt.detail?.trim();
    cleaned.push({
      label,
      ...(detail ? { detail } : {}),
      ...(recommended ? { recommended: true } : {}),
    });
  }

  if (cleaned.length < 2) return null;
  return cleaned;
}

function parseOptionText(raw: string): QuestionOption {
  let label = decodeJsonField(raw);
  let recommended = false;
  if (/\(recommended\)\s*$/i.test(label)) {
    recommended = true;
    label = label.replace(/\(recommended\)\s*$/i, '').trim();
  } else if (/\[recommended\]\s*$/i.test(label)) {
    recommended = true;
    label = label.replace(/\[recommended\]\s*$/i, '').trim();
  }
  return { label, ...(recommended ? { recommended: true } : {}) };
}

function parseIdList(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((x): x is string => typeof x === 'string')
          .map((x) => x.trim())
          .filter(Boolean);
      }
    } catch {
      // Fall through to token splitting
    }
  }
  return trimmed
    .split(/[\s,]+/)
    .map((tok) => decodeJsonField(tok))
    .filter(Boolean);
}

function tryParseJsonDirective(raw: string): ParsedQuestionDirective | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;

  let obj: unknown;
  try {
    obj = JSON.parse(trimmed);
  } catch {
    return null;
  }

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const rec = obj as Record<string, unknown>;

  const withdrawVal = rec.withdraw ?? rec.withdrawn;
  if (withdrawVal !== undefined) {
    const ids = Array.isArray(withdrawVal)
      ? withdrawVal.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean)
      : typeof withdrawVal === 'string'
        ? parseIdList(withdrawVal)
        : [];
    if (ids.length === 0) return null;
    const reason = typeof rec.reason === 'string' && rec.reason.trim() ? rec.reason.trim() : undefined;
    return { kind: 'withdraw', ids, ...(reason ? { reason } : {}) };
  }

  const question = typeof rec.question === 'string' ? rec.question.trim() : '';
  if (!question || !Array.isArray(rec.options)) return null;

  const rawOptions: QuestionOption[] = [];
  for (const item of rec.options) {
    if (typeof item === 'string') {
      rawOptions.push(parseOptionText(item));
    } else if (item && typeof item === 'object' && !Array.isArray(item)) {
      const optRec = item as Record<string, unknown>;
      const label = typeof optRec.label === 'string' ? optRec.label : '';
      const base = parseOptionText(label);
      const detail = typeof optRec.detail === 'string' ? optRec.detail : undefined;
      const recommended =
        typeof optRec.recommended === 'boolean' ? optRec.recommended : base.recommended;
      rawOptions.push({
        label: base.label,
        ...(detail ? { detail } : {}),
        ...(recommended ? { recommended: true } : {}),
      });
    }
  }

  const options = normalizeOptions(rawOptions);
  if (!options) return null;

  const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : undefined;
  const bulletinRaw = rec.bulletinId ?? rec.bulletin ?? rec.bulletin_id;
  const bulletinId = typeof bulletinRaw === 'string' && bulletinRaw.trim() ? bulletinRaw.trim() : undefined;
  const multiSelect = Boolean(rec.multiSelect ?? rec.multi_select ?? rec.multi);
  const reopen = Boolean(rec.reopen);
  const context = typeof rec.context === 'string' && rec.context.trim() ? rec.context.trim() : undefined;

  return {
    kind: 'question',
    ...(id ? { id } : {}),
    ...(bulletinId ? { bulletinId } : {}),
    multiSelect,
    reopen,
    question,
    ...(context ? { context } : {}),
    options,
  };
}

const KEY_LINE_RE = /^([a-zA-Z][a-zA-Z0-9_-]*)\s*:\s*(.*)$/;
const OPTION_BULLET_RE = /^[-*]\s+(.+)$/;

const QUESTION_KEYS = new Set([
  'id',
  'bulletin',
  'bulletinid',
  'bulletin_id',
  'bulletin-id',
  'multiselect',
  'multi_select',
  'multi-select',
  'multi',
  'reopen',
  'question',
  'context',
  'options',
  'detail',
  'withdraw',
  'withdrawn',
  'reason',
]);

export function parseQuestionDirective(raw: string): ParsedQuestionDirective | null {
  const fromJson = tryParseJsonDirective(raw);
  if (fromJson) return fromJson;

  const lines = raw.split(/\r?\n/);
  let id: string | undefined;
  let bulletinId: string | undefined;
  let multiSelect = false;
  let reopen = false;
  const questionLines: string[] = [];
  const contextLines: string[] = [];
  const withdrawIds: string[] = [];
  const reasonLines: string[] = [];
  let isWithdrawal = false;
  const options: QuestionOption[] = [];

  type ActiveField = 'question' | 'context' | 'option' | 'detail' | 'reason' | null;
  let activeField: ActiveField = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (activeField === 'question' && questionLines.length > 0) {
        questionLines.push('');
      } else if (activeField === 'context' && contextLines.length > 0) {
        contextLines.push('');
      } else if (activeField === 'detail' && options.length > 0) {
        const prev = options[options.length - 1];
        prev.detail = `${prev.detail ?? ''}\n`;
      } else if (activeField === 'reason' && reasonLines.length > 0) {
        reasonLines.push('');
      }
      continue;
    }

    const bulletMatch = OPTION_BULLET_RE.exec(trimmed);
    const keyMatch = !bulletMatch ? KEY_LINE_RE.exec(trimmed) : null;
    const key = keyMatch ? keyMatch[1].toLowerCase() : '';

    if (keyMatch && QUESTION_KEYS.has(key)) {
      const val = keyMatch[2];
      switch (key) {
        case 'withdraw':
        case 'withdrawn':
          isWithdrawal = true;
          withdrawIds.push(...parseIdList(val));
          activeField = null;
          break;
        case 'reason': {
          const decoded = decodeJsonField(val);
          if (decoded) reasonLines.push(decoded);
          activeField = 'reason';
          break;
        }
        case 'id': {
          const decoded = decodeJsonField(val);
          if (decoded) id = decoded;
          activeField = null;
          break;
        }
        case 'bulletin':
        case 'bulletinid':
        case 'bulletin_id':
        case 'bulletin-id': {
          const decoded = decodeJsonField(val);
          if (decoded) bulletinId = decoded;
          activeField = null;
          break;
        }
        case 'multiselect':
        case 'multi_select':
        case 'multi-select':
        case 'multi':
          multiSelect = parseBool(val);
          activeField = null;
          break;
        case 'reopen':
          reopen = parseBool(val);
          activeField = null;
          break;
        case 'question': {
          const decoded = decodeJsonField(val);
          if (decoded) questionLines.push(decoded);
          activeField = 'question';
          break;
        }
        case 'context': {
          const decoded = decodeJsonField(val);
          if (decoded) contextLines.push(decoded);
          activeField = 'context';
          break;
        }
        case 'options':
          activeField = null;
          break;
        case 'detail':
          if (options.length > 0) {
            const prev = options[options.length - 1];
            const decoded = decodeJsonField(val);
            prev.detail = prev.detail ? `${prev.detail}\n${decoded}` : decoded;
            activeField = 'detail';
          }
          break;
      }
      continue;
    }

    if (bulletMatch) {
      if (isWithdrawal && !questionLines.length) {
        withdrawIds.push(...parseIdList(bulletMatch[1]));
        continue;
      }
      const opt = parseOptionText(bulletMatch[1]);
      if (opt.label) {
        options.push(opt);
        activeField = 'option';
      }
      continue;
    }

    // Continuation lines for multiline fields
    if (activeField === 'question') {
      questionLines.push(trimmed);
    } else if (activeField === 'context') {
      contextLines.push(trimmed);
    } else if (activeField === 'reason') {
      reasonLines.push(trimmed);
    } else if ((activeField === 'detail' || activeField === 'option') && options.length > 0) {
      const prev = options[options.length - 1];
      const decoded = decodeJsonField(trimmed);
      prev.detail = prev.detail ? `${prev.detail}\n${decoded}` : decoded;
      activeField = 'detail';
    }
  }

  if (isWithdrawal) {
    const uniqueIds = Array.from(new Set(withdrawIds.filter(Boolean)));
    if (uniqueIds.length === 0) return null;
    const reason = reasonLines.join('\n').trim() || undefined;
    return { kind: 'withdraw', ids: uniqueIds, ...(reason ? { reason } : {}) };
  }

  const question = questionLines.join('\n').trim();
  const context = contextLines.join('\n').trim() || undefined;
  const normalizedOptions = normalizeOptions(options);
  if (!question || !normalizedOptions) return null;

  return {
    kind: 'question',
    ...(id ? { id } : {}),
    ...(bulletinId ? { bulletinId } : {}),
    multiSelect,
    reopen,
    question,
    ...(context ? { context } : {}),
    options: normalizedOptions,
  };
}

export function parseQuestionWithdrawal(raw: string): ParsedQuestionWithdrawal | null {
  const parsed = parseQuestionDirective(raw);
  return parsed && parsed.kind === 'withdraw' ? parsed : null;
}

export function parseQuestionBlock(raw: string): ParsedQuestionBlock | null {
  const parsed = parseQuestionDirective(raw);
  return parsed && parsed.kind !== 'withdraw' ? parsed : null;
}

export function splitQuestionMessage(text: string): QuestionMessageSegment[] {
  const lines = text.split(/\r?\n/);
  const segments: QuestionMessageSegment[] = [];
  let textBuf: string[] = [];

  const flushText = () => {
    if (textBuf.length === 0) return;
    const chunk = textBuf.join('\n');
    textBuf = [];
    if (chunk) {
      const prev = segments[segments.length - 1];
      if (prev && prev.type === 'text') {
        prev.text = `${prev.text}\n${chunk}`;
      } else {
        segments.push({ type: 'text', text: chunk });
      }
    }
  };

  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let fenceIsQuestion = false;
  let fenceStartLines: string[] = [];
  let fenceBodyLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!inFence) {
      const openMatch = /^(`{3,}|~{3,})(.*)$/.exec(trimmed);
      if (openMatch) {
        const ch = openMatch[1][0];
        const len = openMatch[1].length;
        const info = openMatch[2].trim().toLowerCase();
        inFence = true;
        fenceChar = ch;
        fenceLen = len;
        fenceIsQuestion = info === 'question' || info.startsWith('question ');
        if (fenceIsQuestion) {
          fenceStartLines = [line];
          fenceBodyLines = [];
        } else {
          textBuf.push(line);
        }
        continue;
      }
      textBuf.push(line);
      continue;
    }

    const isClose =
      trimmed.length >= fenceLen &&
      trimmed[0] === fenceChar &&
      trimmed === fenceChar.repeat(trimmed.length);

    if (isClose) {
      if (fenceIsQuestion) {
        const rawBody = fenceBodyLines.join('\n');
        const parsed = parseQuestionDirective(rawBody);
        if (parsed) {
          flushText();
          if (parsed.kind === 'withdraw') {
            segments.push({ type: 'withdraw', raw: rawBody, parsed });
          } else {
            segments.push({ type: 'question', raw: rawBody, parsed });
          }
        } else {
          textBuf.push(...fenceStartLines, ...fenceBodyLines, line);
        }
        fenceStartLines = [];
        fenceBodyLines = [];
      } else {
        textBuf.push(line);
      }
      inFence = false;
      fenceIsQuestion = false;
      continue;
    }

    if (fenceIsQuestion) {
      fenceBodyLines.push(line);
    } else {
      textBuf.push(line);
    }
  }

  if (inFence && fenceIsQuestion) {
    textBuf.push(...fenceStartLines, ...fenceBodyLines);
  }
  flushText();

  return segments;
}

export function extractQuestionBlocks(text: string): ParsedQuestionDirective[] {
  const out: ParsedQuestionDirective[] = [];
  for (const seg of splitQuestionMessage(text)) {
    if (seg.type === 'question' || seg.type === 'withdraw') {
      out.push(seg.parsed);
    }
  }
  return out;
}

export function formatQuestionAnswer(
  q: Pick<QuestionView, 'id' | 'question' | 'multiSelect'>,
  answer: string | string[],
  note?: string,
): string {
  const selected = Array.isArray(answer) ? answer.filter(Boolean).join(', ') : answer.trim();
  const cleanNote = note?.trim();
  const head = q.question.replace(/\s+/g, ' ').trim();
  if (selected && cleanNote) {
    return `${head} → ${selected} (${cleanNote})`;
  }
  if (selected) {
    return `${head} → ${selected}`;
  }
  if (cleanNote) {
    return `${head} → ${cleanNote}`;
  }
  return head;
}

export function formatQuestionGroupAnswer(answers: QuestionAnswerInput[]): string {
  return answers
    .map((entry) => formatQuestionAnswer(entry.question, entry.option, entry.note))
    .filter(Boolean)
    .join('\n');
}
