import type { BundledLanguage, HighlighterGeneric } from 'shiki';
import { TOKI_CODE_THEME } from './codeTheme.ts';

type ShikiHighlighter = HighlighterGeneric<BundledLanguage, 'toki-light'>;

const MAX_HIGHLIGHT_CHARS = 40_000;

export interface HighlightToken {
  content: string;
  color?: string;
  fontStyle?: number;
  italic?: boolean;
  bold?: boolean;
}

const LANG_ALIASES: Record<string, string> = {
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  sh: 'bash',
  zsh: 'bash',
  shell: 'bash',
  fish: 'bash',
  console: 'shellsession',
  'sh-session': 'shellsession',
  'shell-session': 'shellsession',
  yml: 'yaml',
  py: 'python',
  pyi: 'python',
  bzl: 'python',
  rs: 'rust',
  md: 'markdown',
  mdx: 'markdown',
  patch: 'diff',
  kt: 'kotlin',
  kts: 'kotlin',
  rb: 'ruby',
  gemspec: 'ruby',
  rake: 'ruby',
  protobuf: 'proto',
  proto3: 'proto',
  cfg: 'ini',
  conf: 'ini',
  env: 'ini',
  dotenv: 'ini',
  properties: 'ini',
  dockerfile: 'docker',
  containerfile: 'docker',
  json5: 'jsonc',
  sass: 'scss',
  htm: 'html',
  svg: 'xml',
  plist: 'xml',
  h: 'c',
  cc: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  hxx: 'cpp',
  cs: 'csharp',
  gql: 'graphql',
  tf: 'hcl',
  tfvars: 'hcl',
  terraform: 'hcl',
  mk: 'makefile',
  gnumakefile: 'makefile',
  ex: 'elixir',
  exs: 'elixir',
};

const SUPPORTED = new Set<string>([
  'typescript',
  'tsx',
  'javascript',
  'jsx',
  'json',
  'jsonc',
  'bash',
  'shellsession',
  'css',
  'scss',
  'less',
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
  'kotlin',
  'ruby',
  'java',
  'swift',
  'proto',
  'ini',
  'docker',
  'c',
  'cpp',
  'csharp',
  'php',
  'graphql',
  'hcl',
  'lua',
  'makefile',
  'elixir',
  'scala',
  'dart',
  'vue',
  'svelte',
  'prisma',
  'nix',
  'zig',
  'r',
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

export function normalizeHighlightLang(rawLang?: string): string | null {
  const norm = (rawLang ?? '').trim().toLowerCase();
  if (!norm) return null;
  const lang = LANG_ALIASES[norm] ?? norm;
  return SUPPORTED.has(lang) ? lang : null;
}

export async function highlightCode(code: string, rawLang?: string): Promise<string | null> {
  if (!code || code.length > MAX_HIGHLIGHT_CHARS) return null;
  const lang = normalizeHighlightLang(rawLang);
  if (!lang) return null;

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

export async function highlightLineTokens(
  code: string,
  rawLang?: string,
): Promise<HighlightToken[][] | null> {
  if (!code || code.length > 1_000_000) return null;
  const lang = normalizeHighlightLang(rawLang);
  if (!lang) return null;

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
      line.map((t) => {
        const fs = t.fontStyle ?? 0;
        return {
          content: t.content,
          color: t.color,
          fontStyle: fs,
          italic: Boolean(fs & 1),
          bold: Boolean(fs & 2),
        };
      }),
    );
  } catch {
    return null;
  }
}

export async function highlightLines(code: string, rawLang?: string): Promise<string[] | null> {
  const tokenLines = await highlightLineTokens(code, rawLang);
  if (!tokenLines) return null;

  return tokenLines.map((line) =>
    line
      .map((t) => {
        const esc = t.content
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        const styles: string[] = [];
        if (t.color) styles.push(`color:${t.color}`);
        if (t.italic) styles.push('font-style:italic');
        if (t.bold) styles.push('font-weight:700');
        if (t.fontStyle && (t.fontStyle & 4)) styles.push('text-decoration:underline');
        return styles.length > 0 ? `<span style="${styles.join(';')}">${esc}</span>` : esc;
      })
      .join(''),
  );
}
