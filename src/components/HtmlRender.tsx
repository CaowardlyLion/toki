import { useEffect, useMemo, useRef, useState } from 'react';

const THEME_TOKEN_NAMES = [
  '--paper',
  '--side',
  '--white',
  '--tint',
  '--ink',
  '--ink-2',
  '--muted',
  '--line',
  '--line-strong',
  '--accent',
  '--accent-hover',
  '--accent-text',
  '--accent-muted-text',
  '--accent-tint',
  '--accent-line',
  '--danger',
  '--danger-tint',
  '--warn-tint',
  '--warn-line',
  '--w-indigo',
  '--w-clay',
  '--w-sage',
  '--w-ochre',
  '--w-plum',
  '--w-teal',
  '--sans',
  '--display',
  '--mono',
  '--r-key',
  '--r-chip',
  '--r-control',
  '--r-card',
  '--r-panel',
] as const;

function readRootThemeVars(): Record<string, string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return {};
  const computed = window.getComputedStyle(document.documentElement);
  const vars: Record<string, string> = {};
  for (const name of THEME_TOKEN_NAMES) {
    const val = computed.getPropertyValue(name).trim();
    if (val) vars[name] = val;
  }
  return vars;
}

function formatThemeStyleBlock(vars: Record<string, string>): string {
  const decls = Object.entries(vars)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n');
  return `<style id="toki-theme-vars">:root {\n${decls}\n}\nbody { margin: 0; color: var(--ink, #1b1a17); font-family: var(--sans, sans-serif); background: transparent; }</style>`;
}

export function HtmlRender({
  html,
  title,
}: {
  html: string;
  title?: string;
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [height, setHeight] = useState(148);

  const srcDoc = useMemo(() => {
    const themeBlock = formatThemeStyleBlock(readRootThemeVars());
    const bridgeScript = `<script>
(function() {
  function report() {
    var h = Math.max(80, Math.min(20000, document.documentElement.scrollHeight || 0));
    if (Number.isFinite(h)) {
      parent.postMessage({ type: 'toki-html-height', height: h }, '*');
    }
  }
  window.addEventListener('message', function(ev) {
    if (ev.data && ev.data.type === 'toki-theme-vars' && ev.data.vars && typeof ev.data.vars === 'object') {
      var root = document.documentElement;
      var entries = Object.entries(ev.data.vars);
      for (var i = 0; i < entries.length; i++) {
        root.style.setProperty(entries[i][0], String(entries[i][1]));
      }
      report();
    }
  });
  window.addEventListener('load', report);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(report).observe(document.documentElement);
  }
  setTimeout(report, 60);
})();
</script>`;

    let doc = html;
    if (/<head[\s>]/i.test(doc)) {
      doc = doc.replace(/<head([^>]*)>/i, `<head$1>${themeBlock}`);
    } else if (/<html[\s>]/i.test(doc)) {
      doc = doc.replace(/<html([^>]*)>/i, `<html$1><head>${themeBlock}</head>`);
    } else {
      doc = `<!doctype html><html><head>${themeBlock}</head><body>${doc}</body></html>`;
    }

    return /<\/body>/i.test(doc)
      ? doc.replace(/<\/body>/i, `${bridgeScript}</body>`)
      : `${doc}${bridgeScript}`;
  }, [html]);

  // Listen for validated finite height messages from iframe
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      if (
        e.data &&
        e.data.type === 'toki-html-height' &&
        typeof e.data.height === 'number' &&
        Number.isFinite(e.data.height)
      ) {
        const clamped = Math.max(80, Math.min(20_000, Math.round(e.data.height)));
        setHeight(clamped);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // Observe theme/attribute changes on document.documentElement and sync vars to iframe
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const syncTheme = () => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage({ type: 'toki-theme-vars', vars: readRootThemeVars() }, '*');
    };

    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style', 'data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  return (
    <iframe
      ref={iframeRef}
      className="html-render-frame"
      sandbox="allow-scripts"
      srcDoc={srcDoc}
      style={{ height }}
      title={title || 'Interactive HTML preview'}
    />
  );
}
