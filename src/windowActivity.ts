export interface DesktopBridge {
  hiddenTitleBar?: boolean;
  vibrancy?: boolean;
  windowFocused?: boolean;
  onWindowActivity?: (cb: (active: boolean) => void) => (() => void) | void;
  onWindowFocus?: (cb: (focused: boolean) => void) => (() => void) | void;
  onFocusChange?: (cb: (focused: boolean) => void) => (() => void) | void;
}

type DesktopWindow = Window & {
  tokiDesktop?: DesktopBridge;
  desktop?: DesktopBridge;
};

let active = true;
const listeners = new Set<(active: boolean) => void>();

export function getDesktopBridge(win: Window = window): DesktopBridge | undefined {
  const w = win as DesktopWindow;
  return w.tokiDesktop ?? w.desktop;
}

export function isWindowActive(): boolean {
  return active;
}

export function subscribeWindowActivity(fn: (active: boolean) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function applyActivity(next: boolean, doc: Document): void {
  const root = doc.documentElement;
  if (root) {
    if (next) delete root.dataset.windowInactive;
    else root.dataset.windowInactive = 'true';
  }
  if (next === active) return;
  active = next;
  for (const fn of listeners) fn(active);
}

export function installWindowActivity(
  win: Window = window,
  doc: Document = document,
): () => void {
  const bridge = getDesktopBridge(win);
  let focused =
    typeof bridge?.windowFocused === 'boolean'
      ? bridge.windowFocused
      : typeof doc.hasFocus === 'function'
        ? doc.hasFocus()
        : true;

  const update = () => {
    applyActivity(!doc.hidden && focused, doc);
  };

  const onFocus = () => {
    focused = true;
    update();
  };

  const onBlur = () => {
    focused = false;
    update();
  };

  const onVisibilityChange = () => {
    update();
  };

  win.addEventListener('focus', onFocus);
  win.addEventListener('blur', onBlur);
  doc.addEventListener('visibilitychange', onVisibilityChange);

  let unsubBridge: (() => void) | void;
  if (typeof bridge?.onWindowActivity === 'function') {
    unsubBridge = bridge.onWindowActivity((nextActive) => {
      focused = nextActive;
      applyActivity(!doc.hidden && nextActive, doc);
    });
  } else if (typeof bridge?.onWindowFocus === 'function') {
    unsubBridge = bridge.onWindowFocus((nextFocused) => {
      focused = nextFocused;
      update();
    });
  } else if (typeof bridge?.onFocusChange === 'function') {
    unsubBridge = bridge.onFocusChange((nextFocused) => {
      focused = nextFocused;
      update();
    });
  }

  update();

  return () => {
    win.removeEventListener('focus', onFocus);
    win.removeEventListener('blur', onBlur);
    doc.removeEventListener('visibilitychange', onVisibilityChange);
    if (typeof unsubBridge === 'function') unsubBridge();
  };
}
