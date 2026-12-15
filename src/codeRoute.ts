import { useCallback, useEffect, useState } from 'react';
import { codeHash, parseCodeHash, type CodeRoute } from '../shared/code.ts';
import { getDesktopBridge } from './windowActivity.ts';

export function isDesktopShell(win: Window = window): boolean {
  return Boolean(getDesktopBridge(win));
}

function readCodeRoute(): CodeRoute | null {
  if (typeof window === 'undefined') return null;
  return parseCodeHash(window.location.hash);
}

export interface UseCodeRouteResult {
  route: CodeRoute | null;
  navigateCode: (root?: string, path?: string, line?: number) => void;
  exitCode: () => void;
}

export function useCodeRoute(): UseCodeRouteResult {
  const [route, setRoute] = useState<CodeRoute | null>(readCodeRoute);

  useEffect(() => {
    const sync = () => {
      setRoute(readCodeRoute());
    };
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  const navigateCode = useCallback((root?: string, path?: string, line?: number) => {
    const nextHash = codeHash(root, path, line);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setRoute(parseCodeHash(nextHash));
  }, []);

  const exitCode = useCallback(() => {
    if (parseCodeHash(window.location.hash)) {
      const cleanUrl = `${window.location.pathname}${window.location.search}`;
      window.history.pushState(null, '', cleanUrl);
    }
    setRoute(null);
  }, []);

  return { route, navigateCode, exitCode };
}
