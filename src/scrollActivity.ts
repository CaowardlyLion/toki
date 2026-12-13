const timers = new WeakMap<Element, number>();

export function installScrollActivity(): () => void {
  const onScroll = (e: Event) => {
    const el = e.target;
    if (!(el instanceof Element)) return;
    el.classList.add('is-scrolling');
    const prev = timers.get(el);
    if (prev !== undefined) window.clearTimeout(prev);
    const next = window.setTimeout(() => {
      el.classList.remove('is-scrolling');
      timers.delete(el);
    }, 900);
    timers.set(el, next);
  };

  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return () => document.removeEventListener('scroll', onScroll, { capture: true });
}
