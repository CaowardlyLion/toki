import React, { useEffect, useMemo, useRef, useState } from 'react';

export function HtmlRenderer({ html }: { html: string }) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [height, setHeight] = useState(148);

  const srcDoc = useMemo(() => {
    const heightScript = `<script>
(function() {
  function report() {
    var h = Math.max(80, Math.min(20000, document.documentElement.scrollHeight));
    parent.postMessage({ type: 'toki-html-height', height: h }, '*');
  }
  window.addEventListener('load', report);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(report).observe(document.documentElement);
  }
  setTimeout(report, 60);
})();
</script>`;
    return html.includes('</body>') ? html.replace('</body>', `${heightScript}</body>`) : `${html}${heightScript}`;
  }, [html]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      if (e.data && e.data.type === 'toki-html-height' && typeof e.data.height === 'number') {
        const clamped = Math.max(80, Math.min(20_000, Math.round(e.data.height)));
        setHeight(clamped);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  return (
    <iframe
      ref={iframeRef}
      className="html-render-frame"
      sandbox="allow-scripts"
      srcDoc={srcDoc}
      style={{ height }}
      title="Interactive HTML preview"
    />
  );
}
