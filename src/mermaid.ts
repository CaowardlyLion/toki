import DOMPurify from 'dompurify';

const CACHE = new Map<string, string>();
const MAX_CACHE = 50;
let queue: Promise<unknown> = Promise.resolve();
let initialized = false;
let idCounter = 0;

export function sanitizeSvg(raw: string): string | null {
  const clean = DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'href', 'xlink:href'],
  });
  const doc = new DOMParser().parseFromString(clean, 'image/svg+xml');
  const svgs = doc.querySelectorAll('svg');
  if (svgs.length !== 1) return null;
  const svg = svgs[0];
  if (!svg.getAttribute('width') && svg.getAttribute('viewBox')) {
    const parts = svg.getAttribute('viewBox')!.trim().split(/\s+/);
    if (parts.length === 4) {
      svg.setAttribute('width', parts[2]);
      svg.setAttribute('height', parts[3]);
    }
  }
  return new XMLSerializer().serializeToString(svg);
}

export function renderMermaid(source: string): Promise<string> {
  const key = source.trim();
  const cached = CACHE.get(key);
  if (cached) {
    CACHE.delete(key);
    CACHE.set(key, cached);
    return Promise.resolve(cached);
  }

  const run = async (): Promise<string> => {
    const { default: mermaid } = await import('mermaid');
    if (!initialized) {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'neutral',
        htmlLabels: false,
        flowchart: {
          curve: 'catmullRom',
          htmlLabels: false,
        },
      });
      initialized = true;
    }

    const renderId = `toki-mmd-${++idCounter}`;
    const timeout = new Promise<never>((_, reject) =>
      window.setTimeout(() => reject(new Error('Mermaid render timeout')), 20_000),
    );
    const result = await Promise.race([mermaid.render(renderId, key), timeout]);
    const sanitized = sanitizeSvg(result.svg);
    if (!sanitized) throw new Error('Invalid Mermaid SVG');

    if (CACHE.size >= MAX_CACHE) {
      const oldest = CACHE.keys().next().value;
      if (oldest) CACHE.delete(oldest);
    }
    CACHE.set(key, sanitized);
    return sanitized;
  };

  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}
