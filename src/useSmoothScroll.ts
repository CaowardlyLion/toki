import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const STICK_THRESHOLD = 80;
const TAU_MS = 80;
const FRAME_CAP_MS = 50;
const DEFAULT_DT_MS = 16.67;

export interface SmoothScrollOptions {
  /** Session or column identity key; changing it snaps to bottom and resets stuck state */
  depsKey: string;
  /** Signal incremented or changed when content grows/streams */
  contentSignal: number;
  /** Whether this scroll container is currently visible (`false` when hidden via `[hidden]`) */
  active?: boolean;
  /** Whether the transcript currently has content (snaps on `!hadContent && hasContent`) */
  hasContent?: boolean;
  /** `'chat'` (single scroll pane) or `'projects'` (outer snapped to 0 + per-column stick/top maps) */
  mode?: 'chat' | 'projects';
  /** Changes when the focused set of project columns changes, clearing per-column maps */
  focusKey?: string;
  /** Token incremented/changed when earlier messages are prepended to trigger prepend anchoring */
  prependSignal?: number;
}

interface PrependAnchor {
  key: string;
  top: number;
}

interface ScrollState {
  stick: boolean;
  lastScrollTop: number;
  lastProgrammaticTop: number | null;
  hadContent: boolean;
  mounted: boolean;
  prevActive: boolean;
  prevDepsKey: string;
  prevMode: 'chat' | 'projects';
  prevFocusKey: string;
  rafId: number | null;
  lastFrameTime: number;
  panelStick: Map<string, boolean>;
  panelScrollTop: Map<string, number>;
  prependAnchor: PrependAnchor | null;
}

function readReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isNearBottom(el: HTMLElement): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight < STICK_THRESHOLD;
}

function getProjectPanels(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('[data-project-scroll]'));
}

function findFirstVisibleEntry(container: HTMLElement): PrependAnchor | null {
  const containerTop = container.getBoundingClientRect().top;
  const nodes = container.querySelectorAll<HTMLElement>('[data-entry-key]');
  for (const node of nodes) {
    const rect = node.getBoundingClientRect();
    if (rect.bottom > containerTop) {
      const key = node.dataset.entryKey;
      if (key) {
        return { key, top: rect.top };
      }
    }
  }
  return null;
}

export function useSmoothScroll(
  containerRef: React.RefObject<HTMLElement | null>,
  optionsOrKey: SmoothScrollOptions | string,
  legacyContentSignal?: number,
): {
  isStuck: boolean;
  snapToBottom: () => void;
  capturePrependAnchor: () => void;
} {
  const opts: SmoothScrollOptions =
    typeof optionsOrKey === 'string'
      ? {
          depsKey: optionsOrKey,
          contentSignal: legacyContentSignal ?? 0,
          active: true,
          hasContent: (legacyContentSignal ?? 0) > 0,
          mode: 'chat',
        }
      : optionsOrKey;

  const active = opts.active ?? true;
  const mode = opts.mode ?? 'chat';
  const hasContent = opts.hasContent ?? opts.contentSignal > 0;
  const focusKey = opts.focusKey ?? '';
  const prependSignal = opts.prependSignal ?? 0;

  const [isStuck, setIsStuck] = useState(true);
  const reducedRef = useRef<boolean>(readReducedMotion());

  const stateRef = useRef<ScrollState>({
    stick: true,
    lastScrollTop: 0,
    lastProgrammaticTop: null,
    hadContent: false,
    mounted: false,
    prevActive: active,
    prevDepsKey: opts.depsKey,
    prevMode: mode,
    prevFocusKey: focusKey,
    rafId: null,
    lastFrameTime: 0,
    panelStick: new Map(),
    panelScrollTop: new Map(),
    prependAnchor: null,
  });

  const latestRef = useRef({
    active,
    hasContent,
    mode,
    depsKey: opts.depsKey,
    focusKey,
  });
  latestRef.current = { active, hasContent, mode, depsKey: opts.depsKey, focusKey };

  // Track reduced-motion media query live
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedRef.current = e.matches;
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const cancelGlide = useCallback(() => {
    const st = stateRef.current;
    if (st.rafId !== null) {
      cancelAnimationFrame(st.rafId);
      st.rafId = null;
    }
    st.lastFrameTime = 0;
  }, []);

  const updateStick = useCallback((next: boolean) => {
    const st = stateRef.current;
    if (st.stick !== next) {
      st.stick = next;
      setIsStuck(next);
    }
  }, []);

  const writeScrollTop = useCallback((el: HTMLElement, nextTop: number) => {
    const st = stateRef.current;
    el.scrollTop = nextTop;
    st.lastProgrammaticTop = el.scrollTop;
    st.lastScrollTop = el.scrollTop;
  }, []);

  const snapToBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    cancelGlide();
    const target = Math.max(0, el.scrollHeight - el.clientHeight);
    writeScrollTop(el, target);
    updateStick(true);
  }, [cancelGlide, containerRef, updateStick, writeScrollTop]);

  const startGlide = useCallback(() => {
    const el = containerRef.current;
    if (!el || !latestRef.current.active) return;

    const target = Math.max(0, el.scrollHeight - el.clientHeight);
    const current = el.scrollTop;
    const dist = Math.abs(target - current);

    if (reducedRef.current || dist <= 0.5 || dist > 2 * el.clientHeight) {
      snapToBottom();
      return;
    }

    const st = stateRef.current;
    if (st.rafId !== null) return;
    st.lastFrameTime = 0;
    st.lastProgrammaticTop = current;

    const tick = (now: number) => {
      const node = containerRef.current;
      const cur = stateRef.current;
      if (!node || !cur.stick || !latestRef.current.active) {
        cur.rafId = null;
        cur.lastFrameTime = 0;
        return;
      }

      const dt = cur.lastFrameTime === 0 ? DEFAULT_DT_MS : Math.max(0, now - cur.lastFrameTime);
      cur.lastFrameTime = now;

      const goal = Math.max(0, node.scrollHeight - node.clientHeight);
      const pos = node.scrollTop;
      const diff = goal - pos;

      if (Math.abs(diff) <= 0.5) {
        writeScrollTop(node, goal);
        cur.rafId = null;
        cur.lastFrameTime = 0;
        return;
      }

      if (Math.abs(diff) > 2 * node.clientHeight || reducedRef.current) {
        writeScrollTop(node, goal);
        cur.rafId = null;
        cur.lastFrameTime = 0;
        return;
      }

      const alpha = 1 - Math.exp(-Math.min(dt, FRAME_CAP_MS) / TAU_MS);
      const nextTop = pos + diff * alpha;
      writeScrollTop(node, nextTop);
      cur.rafId = requestAnimationFrame(tick);
    };

    st.rafId = requestAnimationFrame(tick);
  }, [containerRef, snapToBottom, writeScrollTop]);

  const capturePrependAnchor = useCallback(() => {
    const el = containerRef.current;
    if (!el || latestRef.current.mode !== 'chat') return;
    cancelGlide();
    stateRef.current.prependAnchor = findFirstVisibleEntry(el);
  }, [cancelGlide, containerRef]);

  // Attach wheel, scroll, and touchstart listeners
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (latestRef.current.mode === 'projects') return;
      if (e.deltaY < 0) {
        cancelGlide();
        updateStick(false);
      }
    };

    const onTouchStart = () => {
      if (latestRef.current.mode === 'projects') return;
      // Cancel active glide without changing stick
      cancelGlide();
    };

    const onScroll = (e: Event) => {
      const st = stateRef.current;
      if (!latestRef.current.active) return;

      if (latestRef.current.mode === 'projects') {
        const target = e.target;
        if (target instanceof HTMLElement && target.dataset.projectScroll) {
          const key = target.dataset.projectScroll;
          st.panelScrollTop.set(key, target.scrollTop);
          st.panelStick.set(key, isNearBottom(target));
        }
        return;
      }

      if (e.target !== el) return;

      const currentTop = el.scrollTop;
      st.lastScrollTop = currentTop;

      // Unpin immediately if scroll jumped > 2px above last programmatic write
      if (st.lastProgrammaticTop !== null && currentTop < st.lastProgrammaticTop - 2) {
        cancelGlide();
        st.lastProgrammaticTop = null;
        updateStick(false);
        return;
      }

      if (st.rafId === null) {
        st.lastProgrammaticTop = null;
        updateStick(isNearBottom(el));
      }
    };

    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    // Use capture so project column scroll events (which don't bubble) are tracked cleanly
    el.addEventListener('scroll', onScroll, { passive: true, capture: true });

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('scroll', onScroll, true);
      cancelGlide();
    };
  }, [cancelGlide, containerRef, updateStick]);

  // Prepend anchor restoration runs synchronously before paint
  useLayoutEffect(() => {
    const el = containerRef.current;
    const st = stateRef.current;
    const anchor = st.prependAnchor;
    if (!el || !anchor || mode !== 'chat') return;

    st.prependAnchor = null;
    const escaped =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(anchor.key)
        : anchor.key.replace(/"/g, '\\"');
    const target = el.querySelector<HTMLElement>(`[data-entry-key="${escaped}"]`);
    if (target) {
      const afterTop = target.getBoundingClientRect().top;
      const delta = afterTop - anchor.top;
      if (delta !== 0) {
        writeScrollTop(el, el.scrollTop + delta);
      }
    }
  }, [prependSignal, opts.contentSignal, mode, containerRef, writeScrollTop]);

  // Main state-machine layout effect
  useLayoutEffect(() => {
    const el = containerRef.current;
    const st = stateRef.current;
    if (!el) return;

    // Hidden: cancel rAF without overwriting lastScrollTop
    if (!active) {
      cancelGlide();
      st.prevActive = false;
      return;
    }

    const wasHidden = !st.prevActive;
    const switchedKey = st.prevDepsKey !== opts.depsKey;
    const switchedMode = st.prevMode !== mode;
    const focusChanged = st.prevFocusKey !== focusKey;
    const firstMount = !st.mounted;
    const firstContent = !st.hadContent && hasContent;

    st.prevActive = true;
    st.prevDepsKey = opts.depsKey;
    st.prevMode = mode;
    st.prevFocusKey = focusKey;
    st.mounted = true;
    if (hasContent) {
      st.hadContent = true;
    } else if (switchedKey || switchedMode) {
      st.hadContent = false;
    }

    // Projects mode: snap outer to 0, manage per-column maps
    if (mode === 'projects') {
      cancelGlide();
      el.scrollTop = 0;

      if (switchedKey || switchedMode || focusChanged) {
        st.panelStick.clear();
        st.panelScrollTop.clear();
      }

      const panels = getProjectPanels(el);
      for (const panel of panels) {
        const key = panel.dataset.projectScroll;
        if (!key) continue;
        const knownStick = st.panelStick.get(key);
        const shouldStick = knownStick ?? true;
        if (wasHidden && !shouldStick) {
          const saved = st.panelScrollTop.get(key);
          if (saved !== undefined) {
            panel.scrollTop = saved;
          }
        } else if (shouldStick) {
          const target = Math.max(0, panel.scrollHeight - panel.clientHeight);
          panel.scrollTop = target;
          st.panelStick.set(key, true);
          st.panelScrollTop.set(key, target);
        }
      }
      return;
    }

    // Chat mode
    if (switchedKey || switchedMode) {
      st.hadContent = hasContent;
      snapToBottom();
      return;
    }

    if (wasHidden) {
      if (st.stick) {
        snapToBottom();
      } else {
        cancelGlide();
        el.scrollTop = st.lastScrollTop;
        st.lastProgrammaticTop = null;
      }
      return;
    }

    if (firstMount || firstContent) {
      snapToBottom();
      return;
    }

    if (st.stick) {
      startGlide();
    }
  }, [
    active,
    mode,
    opts.depsKey,
    opts.contentSignal,
    hasContent,
    focusKey,
    containerRef,
    cancelGlide,
    snapToBottom,
    startGlide,
  ]);

  return { isStuck, snapToBottom, capturePrependAnchor };
}
