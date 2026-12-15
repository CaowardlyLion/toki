import type { BulletinState } from './types.ts';

export interface ParsedBulletinBlock {
  id: string;
  title: string;
  project?: string;
  repo?: string;
  state?: BulletinState;
  rawState?: string;
  looksFinished?: boolean;
  links: string[];
  imagePaths?: string[];
  body: string;
}

const RECOGNIZED_KEYS = new Set([
  'id',
  'title',
  'project',
  'repo',
  'state',
  'link',
  'links',
  'image',
  'images',
  'looksfinished',
  'looks_finished',
  'looks-finished',
]);

export function normalizeBulletinState(raw?: string | null): BulletinState | undefined {
  if (!raw) return undefined;
  const norm = raw.trim().toLowerCase().replace(/_/g, '-');
  if (norm === 'needs-eric' || norm === 'in-progress' || norm === 'done') {
    return norm;
  }
  return undefined;
}

function splitListTokens(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function isValidBulletinLink(link: string): boolean {
  return /^(?:https?:\/\/|toshi:\/\/|\/)/i.test(link);
}

export function bulletinProblem(parsed: Partial<ParsedBulletinBlock> | null | undefined): string | null {
  if (!parsed) return 'Missing bulletin block';
  const id = parsed.id?.trim() ?? '';
  if (!id) return 'Missing bulletin id';
  if (/\s/.test(id)) return 'Bulletin id must not contain whitespace';

  const title = parsed.title?.trim() ?? '';
  if (!title) return 'Missing bulletin title';

  if (parsed.rawState !== undefined && !normalizeBulletinState(parsed.rawState)) {
    return `Invalid bulletin state: ${parsed.rawState}`;
  }
  if (parsed.state !== undefined && !normalizeBulletinState(parsed.state)) {
    return `Invalid bulletin state: ${String(parsed.state)}`;
  }

  if (parsed.links) {
    for (const link of parsed.links) {
      if (!isValidBulletinLink(link)) {
        return `Invalid bulletin link: ${link}`;
      }
    }
  }

  const body = parsed.body?.trim() ?? '';
  if (!body) return 'Missing bulletin body';

  return null;
}

export function parseBulletinBlock(raw: string): ParsedBulletinBlock | null {
  const lines = raw.split(/\r?\n/);
  let id = '';
  let title = '';
  let project: string | undefined;
  let repo: string | undefined;
  let state: BulletinState | undefined;
  let rawState: string | undefined;
  let looksFinished: boolean | undefined;
  const links: string[] = [];
  const seenLinks = new Set<string>();
  const imagePaths: string[] = [];
  const seenImages = new Set<string>();

  let sawHeader = false;
  let bodyStart = lines.length;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      if (sawHeader) {
        bodyStart = i + 1;
        break;
      }
      continue;
    }

    const headerMatch = /^([a-zA-Z][a-zA-Z0-9_-]*)\s*:\s*(.*)$/.exec(trimmed);
    const key = headerMatch ? headerMatch[1].toLowerCase() : '';

    if (!headerMatch || !RECOGNIZED_KEYS.has(key)) {
      bodyStart = i;
      break;
    }

    sawHeader = true;
    const val = headerMatch[2].trim();

    switch (key) {
      case 'id':
        id = val;
        break;
      case 'title':
        title = val;
        break;
      case 'project':
        if (val) project = val;
        break;
      case 'repo':
        if (val) repo = val;
        break;
      case 'state':
        if (val) {
          rawState = val;
          state = normalizeBulletinState(val);
        }
        break;
      case 'link':
      case 'links':
        for (const token of splitListTokens(val)) {
          if (!seenLinks.has(token)) {
            seenLinks.add(token);
            links.push(token);
          }
        }
        break;
      case 'image':
      case 'images':
        for (const token of splitListTokens(val)) {
          if (!seenImages.has(token)) {
            seenImages.add(token);
            imagePaths.push(token);
          }
        }
        break;
      case 'looksfinished':
      case 'looks_finished':
      case 'looks-finished':
        looksFinished = /^(?:true|yes|1)$/i.test(val);
        break;
    }
  }

  const body = lines.slice(bodyStart).join('\n').trim();
  if (!id || !title) return null;

  return {
    id,
    title,
    ...(project ? { project } : {}),
    ...(repo ? { repo } : {}),
    ...(state ? { state } : {}),
    ...(rawState ? { rawState } : {}),
    ...(looksFinished !== undefined ? { looksFinished } : {}),
    links,
    ...(imagePaths.length > 0 ? { imagePaths } : {}),
    body,
  };
}

export function formatBulletinBlock(block: {
  id: string;
  title: string;
  project?: string;
  repo?: string;
  state?: BulletinState;
  looksFinished?: boolean;
  links?: string[];
  imagePaths?: string[];
  body: string;
}): string {
  const headers: string[] = [
    `id: ${block.id.trim()}`,
    `title: ${block.title.trim()}`,
  ];
  if (block.project?.trim()) headers.push(`project: ${block.project.trim()}`);
  if (block.repo?.trim()) headers.push(`repo: ${block.repo.trim()}`);
  if (block.state) headers.push(`state: ${block.state}`);
  if (block.looksFinished) headers.push('looksFinished: true');
  if (block.links && block.links.length > 0) {
    headers.push(`links: ${block.links.join(' ')}`);
  }
  if (block.imagePaths && block.imagePaths.length > 0) {
    headers.push(`images: ${block.imagePaths.join(' ')}`);
  }

  const body = block.body.trim();
  return body ? `${headers.join('\n')}\n\n${body}` : headers.join('\n');
}

export function bulletinLinkLabel(url: string): string {
  const trimmed = url.trim();
  const prMatch = /^https?:\/\/(?:www\.)?(?:coinbase\.ghe\.com|github\.com)\/([^/\s]+)\/([^/\s]+)\/pull\/(\d+)/i.exec(
    trimmed,
  );
  if (prMatch) {
    return `${prMatch[1]}/${prMatch[2]} #${prMatch[3]}`;
  }
  const bdocMatch = /^https?:\/\/bdocs\.cbhq\.net\/d\/([a-zA-Z0-9_-]+)/i.exec(trimmed);
  if (bdocMatch) {
    return `bdocs/${bdocMatch[1]}`;
  }
  return trimmed.replace(/^https?:\/\/(?:www\.)?/i, '').replace(/\/$/, '');
}
