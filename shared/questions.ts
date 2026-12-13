import type { QuestionOption } from './types.ts';

export interface ParsedQuestionBlock {
  id: string;
  bulletinId?: string;
  multiSelect?: boolean;
  reopen?: boolean;
  question: string;
  context?: string;
  options: QuestionOption[];
}

export function parseQuestionBlock(raw: string): ParsedQuestionBlock | null {
  const lines = raw.split(/\r?\n/);
  let id = '';
  let bulletinId: string | undefined;
  let multiSelect = false;
  let reopen = false;
  let question = '';
  let context: string | undefined;
  const options: QuestionOption[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('id:')) {
      id = line.slice(3).trim();
    } else if (line.startsWith('bulletin:')) {
      bulletinId = line.slice(9).trim();
    } else if (line.startsWith('multiSelect:')) {
      multiSelect = line.slice(12).trim() === 'true';
    } else if (line.startsWith('reopen:')) {
      reopen = line.slice(7).trim() === 'true';
    } else if (line.startsWith('question:')) {
      question = line.slice(9).trim();
    } else if (line.startsWith('context:')) {
      context = line.slice(8).trim();
    } else if (line.startsWith('- ')) {
      let label = line.slice(2).trim();
      let recommended = false;
      if (/\(recommended\)\s*$/i.test(label)) {
        recommended = true;
        label = label.replace(/\(recommended\)\s*$/i, '').trim();
      } else if (/\[recommended\]\s*$/i.test(label)) {
        recommended = true;
        label = label.replace(/\[recommended\]\s*$/i, '').trim();
      }
      if (label) {
        options.push({ label, recommended });
      }
    } else if (line.startsWith('detail:') && options.length > 0) {
      const prev = options[options.length - 1];
      prev.detail = line.slice(7).trim();
    }
  }

  if (!id || !question || options.length < 2 || options.length > 4) return null;
  const labels = new Set(options.map((o) => o.label.toLowerCase()));
  if (labels.size !== options.length) return null;
  if (options.filter((o) => o.recommended).length > 1) return null;

  return {
    id,
    bulletinId,
    multiSelect,
    reopen,
    question,
    context,
    options,
  };
}
