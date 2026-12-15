import { languageForPath } from '../shared/code.ts';

export { languageForPath };

let hljsPromise: Promise<typeof import('highlight.js')> | null = null;

const HLJS_LANGUAGES = [
  'typescript',
  'javascript',
  'python',
  'go',
  'rust',
  'java',
  'kotlin',
  'ruby',
  'swift',
  'c',
  'cpp',
  'csharp',
  'php',
  'bash',
  'shell',
  'json',
  'sql',
  'css',
  'scss',
  'less',
  'xml',
  'yaml',
  'ini',
  'dockerfile',
  'protobuf',
  'graphql',
  'makefile',
  'diff',
  'markdown',
  'lua',
  'elixir',
  'scala',
];

const HLJS_TO_SHIKI: Record<string, string> = {
  dockerfile: 'docker',
  protobuf: 'proto',
  shell: 'shellsession',
};

export async function detectLanguage(code: string, filePath?: string): Promise<string | null> {
  if (filePath) {
    const byPath = languageForPath(filePath);
    if (byPath && byPath !== 'text') return byPath;
  }

  const sample = code.slice(0, 8000);
  if (sample.trim().length < 12) return null;
  if (!hljsPromise) {
    hljsPromise = import('highlight.js');
  }
  try {
    const mod = await hljsPromise;
    const hljs = mod.default;
    const res = hljs.highlightAuto(sample, HLJS_LANGUAGES);
    if (res.language && res.relevance >= 5) {
      return HLJS_TO_SHIKI[res.language] ?? res.language;
    }
  } catch {
    // ignore detection errors
  }
  return null;
}
