import { useCallback, useEffect, useRef, useState } from 'react';

const STICK_THRESHOLD = 80;
const TAU_MS = 80;
const FRAME_CAP_MS = 50;

export function useSmoothScroll(
  containerRef: React.RefObject<HTMLElement | null>,
  depsKey: string,
  contentSignal: number,
) {
  const [isStuck, setIsStuck] = useState(true);
  const stuckRef = useRef(true);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const lastProgrammaticTopRef = useRef<number>(0);
  const glidingRef = useRef(false);
  const prevDepsRef = useRef(depsKey);
  const hadContentRef = useRef(false);

  const cancelGlide = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    glidingRef.current = false;
  }, []);

  const setStuck = useCallback((v: boolean) => {
    stuckRef.current = v;
    setIsStuck(v);
  }, []);

  const snapToBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    cancelGlide();
    const target = Math.max(0, el.scrollHeight - el.clientHeight);
    el.scrollTop = target;
    lastProgrammaticTopRef.current = target;
    setStuck(true);
  }, [cancelGlide, containerRef, setStuck]);

  const startGlide = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = Math.max(0, el.scrollHeight - el.clientHeight);
    const dist = target - el.scrollTop;

    if (reduced || dist <= 0.5 || dist > el.clientHeight * 2) {
      snapToBottom();
      return;
    }

    if (glidingRef.current) return;
    glidingRef.current = true;
    lastTimeRef.current = performance.now();
    lastProgrammaticTopRef.current = el.scrollTop;

    const tick = (now: number) => {
      const node = containerRef.current;
      if (!node || !stuckRef.current) {
        glidingRef.current = false;
        rafRef.current = null;
        return;
      }
      const dt = Math.min(FRAME_CAP_MS, Math.max(0, now - lastTimeRef.current));
      lastTimeRef.current = now;
      const goal = Math.max(0, node.scrollHeight - node.clientHeight);
      const remaining = goal - node.scrollTop;
      if (remaining <= 0.5) {
        node.scrollTop = goal;
        lastProgrammaticTopRef.current = goal;
        glidingRef.current = false;
        rafRef.current = null;
        return;
      }
      const alpha = 1 - Math.exp(-dt / TAU_MS);
      const nextTop = node.scrollTop + remaining * alpha;
      node.scrollTop = nextTop;
      lastProgrammaticTopRef.current = nextTop;
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [containerRef, snapToBottom]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) {
        cancelGlide();
        setStuck(false);
      }
    };

    const onScroll = () => {
      const remaining = el.scrollHeight - el.clientHeight - el.scrollTop;
      if (glidingRef.current && el.scrollTop < lastProgrammaticTopRef.current - 2) {
        cancelGlide();
        setStuck(false);
        return;
      }
      if (!glidingRef.current) {
        if (remaining < STICK_THRESHOLD) {
          if (!stuckRef.current) setStuck(true);
        } else if (stuckRef.current) {
          setStuck(false);
        }
      }
    };

    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('scroll', onScroll);
      cancelGlide();
    };
  }, [cancelGlide, containerRef, setStuck]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (prevDepsRef.current !== depsKey || !hadContentRef.current) {
      prevDepsRef.current = depsKey;
      hadContentRef.current = true;
      snapToBottom();
      return;
    }
    if (stuckRef.current) {
      startGlide();
    }
  }, [depsKey, contentSignal, containerRef, snapToBottom, startGlide]);

  return { isStuck, snapToBottom };
}
