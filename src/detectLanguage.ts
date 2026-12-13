let hljsPromise: Promise<typeof import('highlight.js')> | null = null;

export async function detectLanguage(code: string): Promise<string | null> {
  const sample = code.slice(0, 8000);
  if (sample.trim().length < 12) return null;
  if (!hljsPromise) {
    hljsPromise = import('highlight.js');
  }
  try {
    const mod = await hljsPromise;
    const hljs = mod.default;
    const res = hljs.highlightAuto(sample, [
      'typescript',
      'javascript',
      'tsx',
      'python',
      'go',
      'rust',
      'bash',
      'json',
      'sql',
      'css',
      'html',
      'yaml',
      'diff',
      'markdown',
    ]);
    if (res.language && res.relevance >= 5) {
      return res.language;
    }
  } catch {
    // ignore detection errors
  }
  return null;
}
