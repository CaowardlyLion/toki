import DOMPurify from 'dompurify';

const CACHE = new Map<string, string>();
const MAX_CACHE = 50;
let queue: Promise<unknown> = Promise.resolve();
let initialized = false;
let idCounter = 0;

const UNSAFE_HREF_RE = /^\s*(?:javascript|vbscript|data):/i;

export function sanitizeSvg(raw: string): string | null {
  const clean = DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_ATTR: ['href', 'xlink:href', 'target'],
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
  });
  const doc = new DOMParser().parseFromString(clean, 'image/svg+xml');
  const svgs = doc.querySelectorAll('svg');
  if (svgs.length !== 1) return null;
  const svg = svgs[0];

  // Strip javascript:/vbscript:/data: links while preserving safe diagram node hrefs
  const elements = svg.querySelectorAll('*');
  for (const el of elements) {
    for (const attr of ['href', 'xlink:href']) {
      const val = el.getAttribute(attr);
      if (val && UNSAFE_HREF_RE.test(val)) {
        el.removeAttribute(attr);
      }
    }
  }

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
    let timerId: number | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timerId = window.setTimeout(() => reject(new Error('Mermaid render timeout')), 20_000);
    });

    try {
      const result = await Promise.race([mermaid.render(renderId, key), timeout]);
      const sanitized = sanitizeSvg(result.svg);
      if (!sanitized) throw new Error('Invalid Mermaid SVG');

      if (CACHE.size >= MAX_CACHE) {
        const oldest = CACHE.keys().next().value;
        if (oldest) CACHE.delete(oldest);
      }
      CACHE.set(key, sanitized);
      return sanitized;
    } finally {
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    }
  };

  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}
