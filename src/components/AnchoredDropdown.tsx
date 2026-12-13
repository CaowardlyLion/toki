import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePresence } from '../usePresence.ts';
import './anchored-dropdown.css';

export function AnchoredDropdown({
  open,
  anchorRef,
  align = 'right',
  className,
  onClose,
  children,
}: {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  align?: 'left' | 'right';
  className?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { mounted, closing } = usePresence(open);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number }>({ top: 76, right: 24 });

  useLayoutEffect(() => {
    if (!mounted || !anchorRef.current) return;
    const updatePosition = () => {
      if (!anchorRef.current) return;
      const rect = anchorRef.current.getBoundingClientRect();
      const panelEl = panelRef.current;
      const panelWidth = panelEl?.offsetWidth ?? 360;
      const panelHeight = panelEl?.offsetHeight ?? 0;
      const margin = 12;

      const rawLeft = align === 'right' ? rect.right - panelWidth : rect.left;
      const maxLeft = Math.max(margin, window.innerWidth - panelWidth - margin);
      const clampedLeft = Math.max(margin, Math.min(rawLeft, maxLeft));

      const rawTop = rect.bottom + 8;
      const maxTop =
        panelHeight > 0
          ? Math.max(margin, window.innerHeight - Math.min(panelHeight, window.innerHeight - margin * 2) - margin)
          : Math.max(margin, window.innerHeight - 160);
      const clampedTop = Math.max(margin, Math.min(rawTop, maxTop));

      setPos({ top: clampedTop, left: clampedLeft });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    return () => window.removeEventListener('resize', updatePosition);
  }, [mounted, open, anchorRef, align]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open, anchorRef, onClose]);

  if (!mounted) return null;

  return (
    <div
      ref={panelRef}
      className={`anchored-dropdown${closing ? ' closing' : ''}${className ? ` ${className}` : ''}`}
      style={pos}
    >
      {children}
    </div>
  );
}
