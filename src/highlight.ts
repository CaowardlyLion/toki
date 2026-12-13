import type { BundledLanguage, HighlighterGeneric } from 'shiki';
import { TOKI_CODE_THEME } from './codeTheme.ts';

type ShikiHighlighter = HighlighterGeneric<BundledLanguage, 'toki-light'>;

const MAX_HIGHLIGHT_CHARS = 40_000;

const LANG_ALIASES: Record<string, string> = {
  ts: 'typescript',
  js: 'javascript',
  sh: 'bash',
  zsh: 'bash',
  shell: 'bash',
  yml: 'yaml',
  py: 'python',
  rs: 'rust',
  md: 'markdown',
  patch: 'diff',
};

const SUPPORTED = new Set<string>([
  'typescript',
  'tsx',
  'javascript',
  'jsx',
  'json',
  'bash',
  'css',
  'html',
  'markdown',
  'diff',
  'python',
  'go',
  'rust',
  'sql',
  'yaml',
  'toml',
  'xml',
]);

let highlighterPromise: Promise<ShikiHighlighter> | null = null;
const loadedLangs = new Set<string>();

async function getHighlighter(): Promise<ShikiHighlighter> {
  if (!highlighterPromise) {
    highlighterPromise = import('shiki').then(({ createHighlighter }) =>
      createHighlighter({
        themes: [TOKI_CODE_THEME],
        langs: [],
      }),
    ) as Promise<ShikiHighlighter>;
  }
  return highlighterPromise;
}

export async function highlightCode(code: string, rawLang?: string): Promise<string | null> {
  if (!code || code.length > MAX_HIGHLIGHT_CHARS) return null;
  const norm = (rawLang ?? '').trim().toLowerCase();
  const lang = LANG_ALIASES[norm] ?? norm;
  if (!lang || !SUPPORTED.has(lang)) return null;

  try {
    const hl = await getHighlighter();
    if (!loadedLangs.has(lang)) {
      await hl.loadLanguage(lang as BundledLanguage);
      loadedLangs.add(lang);
    }
    return hl.codeToHtml(code, {
      lang,
      theme: 'toki-light',
    });
  } catch {
    return null;
  }
}

export async function highlightLines(code: string, rawLang?: string): Promise<string[] | null> {
  if (!code || code.length > 1_000_000) return null;
  const norm = (rawLang ?? '').trim().toLowerCase();
  const lang = LANG_ALIASES[norm] ?? norm;
  if (!lang || !SUPPORTED.has(lang)) return null;

  try {
    const hl = await getHighlighter();
    if (!loadedLangs.has(lang)) {
      await hl.loadLanguage(lang as BundledLanguage);
      loadedLangs.add(lang);
    }
    const { tokens } = hl.codeToTokens(code, {
      lang: lang as BundledLanguage,
      theme: 'toki-light',
    });
    return tokens.map((line) =>
      line
        .map((t) => {
          const esc = t.content
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          const style = t.color ? `color:${t.color}` : '';
          return style ? `<span style="${style}">${esc}</span>` : esc;
        })
        .join(''),
    );
  } catch {
    return null;
  }
}
