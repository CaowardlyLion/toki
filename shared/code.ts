export interface CodeRoute {
  active: boolean;
  repoId?: string;
  path?: string;
  line?: number;
}

export function parseCodeHash(hash: string): CodeRoute {
  const clean = hash.replace(/^#/, '');
  if (!clean.startsWith('code')) return { active: false };
  const rest = clean.slice(4).replace(/^\//, '');
  if (!rest) return { active: true };
  const slashIdx = rest.indexOf('/');
  if (slashIdx === -1) {
    return { active: true, repoId: decodeURIComponent(rest) };
  }
  const repoId = decodeURIComponent(rest.slice(0, slashIdx));
  const pathPart = rest.slice(slashIdx + 1);
  const lineMatch = /:L(\d+)$/.exec(pathPart);
  if (lineMatch) {
    return {
      active: true,
      repoId,
      path: decodeURIComponent(pathPart.slice(0, lineMatch.index)),
      line: Number(lineMatch[1]),
    };
  }
  return { active: true, repoId, path: decodeURIComponent(pathPart) };
}

export function formatCodeHash(repoId?: string, path?: string, line?: number): string {
  if (!repoId) return '#code';
  if (!path) return `#code/${encodeURIComponent(repoId)}`;
  const base = `#code/${encodeURIComponent(repoId)}/${path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;
  return line ? `${base}:L${line}` : base;
}
