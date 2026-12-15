export type CodeSearchMode = 'files' | 'grep';
export type CodeSearchQueryMode = 'plain' | 'regex' | 'fuzzy';

export interface CodeRoute {
  active?: boolean;
  root?: string;
  repoId?: string;
  path?: string;
  line?: number;
}

export interface CodeSearchMatch {
  root: string;
  repoId?: string;
  path: string;
  line: number;
  column?: number;
  endColumn?: number;
  preview: string;
  ranges?: Array<[number, number]>;
}

export interface CodeSearchResult {
  query: string;
  mode: CodeSearchMode;
  queryMode?: CodeSearchQueryMode;
  caseSensitive?: boolean;
  regexFallback?: boolean;
  truncated?: boolean;
  total?: number;
  matches: CodeSearchMatch[];
}

export interface CodeFileResponse {
  root: string;
  path: string;
  language: string;
  content: string;
  lines?: number;
  sizeBytes?: number;
  binary?: boolean;
  truncated?: boolean;
}

export interface CodeTreeEntry {
  name: string;
  path: string;
  kind: 'file' | 'dir';
  language?: string;
  children?: CodeTreeEntry[];
}

export interface CodeRootInfo {
  id: string;
  name: string;
  path: string;
  branch?: string;
  isGit?: boolean;
}

const BASENAME_LANGUAGES: Record<string, string> = {
  dockerfile: 'docker',
  containerfile: 'docker',
  makefile: 'makefile',
  gnumakefile: 'makefile',
  'tsconfig.json': 'jsonc',
  'jsconfig.json': 'jsonc',
  'biome.json': 'jsonc',
  '.eslintrc.json': 'jsonc',
  '.gitignore': 'ini',
  '.gitattributes': 'ini',
  '.npmrc': 'ini',
  '.editorconfig': 'ini',
  '.env': 'ini',
  'cargo.lock': 'toml',
  'cargo.toml': 'toml',
  'go.mod': 'go',
  'go.sum': 'text',
  gemfile: 'ruby',
  rakefile: 'ruby',
  podfile: 'ruby',
  build: 'python',
  'build.bazel': 'python',
  workspace: 'python',
};

const EXT_LANGUAGES: Record<string, string> = {
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  json: 'json',
  jsonc: 'jsonc',
  json5: 'jsonc',
  md: 'markdown',
  mdx: 'markdown',
  markdown: 'markdown',
  css: 'css',
  scss: 'scss',
  sass: 'scss',
  less: 'less',
  html: 'html',
  htm: 'html',
  xml: 'xml',
  svg: 'xml',
  plist: 'xml',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'toml',
  ini: 'ini',
  cfg: 'ini',
  conf: 'ini',
  properties: 'ini',
  env: 'ini',
  py: 'python',
  pyi: 'python',
  bzl: 'python',
  rb: 'ruby',
  gemspec: 'ruby',
  rake: 'ruby',
  go: 'go',
  rs: 'rust',
  java: 'java',
  kt: 'kotlin',
  kts: 'kotlin',
  swift: 'swift',
  c: 'c',
  h: 'c',
  cc: 'cpp',
  cpp: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  hxx: 'cpp',
  cs: 'csharp',
  php: 'php',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  fish: 'bash',
  shell: 'bash',
  shellsession: 'shellsession',
  console: 'shellsession',
  sql: 'sql',
  graphql: 'graphql',
  gql: 'graphql',
  proto: 'proto',
  diff: 'diff',
  patch: 'diff',
  dockerfile: 'docker',
  mk: 'makefile',
  tf: 'hcl',
  tfvars: 'hcl',
  hcl: 'hcl',
  lua: 'lua',
  r: 'r',
  ex: 'elixir',
  exs: 'elixir',
  scala: 'scala',
  dart: 'dart',
  vue: 'vue',
  svelte: 'svelte',
  prisma: 'prisma',
  nix: 'nix',
  zig: 'zig',
};

export function languageForPath(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/').trim();
  if (!normalized) return 'text';
  const base = (normalized.split('/').pop() ?? '').toLowerCase();
  if (!base) return 'text';

  if (base in BASENAME_LANGUAGES) {
    return BASENAME_LANGUAGES[base];
  }
  if (base.startsWith('dockerfile.')) return 'docker';
  if (base.startsWith('.env.')) return 'ini';

  const dotIdx = base.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === base.length - 1) return 'text';
  const ext = base.slice(dotIdx + 1);
  return EXT_LANGUAGES[ext] ?? 'text';
}

function safeDecode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function isPositiveSafeInt(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1;
}

export function parseCodeHash(hash: string): CodeRoute | null {
  const clean = hash.replace(/^#/, '');
  if (clean !== 'code' && !clean.startsWith('code/')) {
    return null;
  }

  if (clean === 'code' || clean === 'code/') {
    return { active: true };
  }

  const rest = clean.slice('code/'.length);
  if (!rest) {
    return { active: true };
  }

  const slashIdx = rest.indexOf('/');
  if (slashIdx === -1) {
    const root = safeDecode(rest);
    if (root === null || !root) return null;
    return { active: true, root, repoId: root };
  }

  const root = safeDecode(rest.slice(0, slashIdx));
  if (root === null || !root) return null;

  const rawPathPart = rest.slice(slashIdx + 1);
  if (!rawPathPart) {
    return { active: true, root, repoId: root };
  }

  let pathSegmentPart = rawPathPart;
  let line: number | undefined;

  const lineSuffixMatch = /:L([^/]*)$/.exec(rawPathPart);
  if (lineSuffixMatch) {
    const rawLine = lineSuffixMatch[1];
    if (!/^\d+$/.test(rawLine)) return null;
    const parsedLine = Number(rawLine);
    if (!isPositiveSafeInt(parsedLine)) return null;
    line = parsedLine;
    pathSegmentPart = rawPathPart.slice(0, lineSuffixMatch.index);
  }

  if (!pathSegmentPart) {
    return null;
  }

  const decodedSegments: string[] = [];
  for (const seg of pathSegmentPart.split('/')) {
    const decoded = safeDecode(seg);
    if (decoded === null) return null;
    decodedSegments.push(decoded);
  }

  const decodedPath = decodedSegments.join('/');
  return {
    active: true,
    root,
    repoId: root,
    path: decodedPath,
    ...(line !== undefined ? { line } : {}),
  };
}

export function codeHash(root?: string, path?: string, line?: number): string {
  if (!root) return '#code';
  if (!path) return `#code/${encodeURIComponent(root)}`;
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  const base = `#code/${encodeURIComponent(root)}/${encodedPath}`;
  if (typeof line === 'number' && isPositiveSafeInt(line)) {
    return `${base}:L${line}`;
  }
  return base;
}

export const formatCodeHash = codeHash;
