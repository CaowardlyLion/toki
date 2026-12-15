import { useEffect, useState } from 'react';

export const CLOSE_MS = 160;

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function usePresence(open: boolean): { mounted: boolean; closing: boolean } {
  const [reduced, setReduced] = useState<boolean>(readReducedMotion);
  const [mounted, setMounted] = useState<boolean>(open);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (reduced) {
      setMounted(open);
      return;
    }
    if (open) {
      setMounted(true);
      return;
    }
    if (!mounted) return;
    const t = window.setTimeout(() => setMounted(false), CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [open, mounted, reduced]);

  if (reduced) {
    return { mounted: open, closing: false };
  }

  return {
    mounted: open || mounted,
    closing: !open && mounted,
  };
}
