import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePresence } from '../usePresence.ts';
import './anchored-dropdown.css';

export interface AnchoredDropdownProps {
  open: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  align?: 'left' | 'right';
  placement?: 'bottom' | 'top';
  inline?: boolean;
  trigger?: React.ReactNode;
  ariaLabel?: string;
  className?: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function AnchoredDropdown({
  open,
  anchorRef,
  align = 'right',
  placement = 'bottom',
  inline = false,
  trigger,
  ariaLabel,
  className,
  onClose,
  children,
}: AnchoredDropdownProps) {
  const { mounted, closing } = usePresence(open);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const useFixed = !inline && !trigger && Boolean(anchorRef);

  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!mounted || !useFixed || !anchorRef?.current) {
      setPos(null);
      return;
    }

    const updatePosition = () => {
      const anchorEl = anchorRef.current;
      if (!anchorEl) return;
      const rect = anchorEl.getBoundingClientRect();
      const panelEl = panelRef.current;
      const panelWidth = panelEl?.offsetWidth ?? 360;
      const panelHeight = panelEl?.offsetHeight ?? 0;
      const margin = 12;

      const rawLeft = align === 'right' ? rect.right - panelWidth : rect.left;
      const maxLeft = Math.max(margin, window.innerWidth - panelWidth - margin);
      const clampedLeft = Math.max(margin, Math.min(rawLeft, maxLeft));

      const rawTop =
        placement === 'top' && panelHeight > 0
          ? rect.top - panelHeight - 8
          : rect.bottom + 8;
      const maxTop =
        panelHeight > 0
          ? Math.max(margin, window.innerHeight - Math.min(panelHeight, window.innerHeight - margin * 2) - margin)
          : Math.max(margin, window.innerHeight - 160);
      const clampedTop = Math.max(margin, Math.min(rawTop, maxTop));

      setPos({ top: clampedTop, left: clampedLeft });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updatePosition);
      if (panelRef.current) ro.observe(panelRef.current);
      if (anchorRef.current) ro.observe(anchorRef.current);
    }

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      ro?.disconnect();
    };
  }, [mounted, open, useFixed, anchorRef, align, placement]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target)) return;
      if (wrapRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open, anchorRef, onClose]);

  const panelClasses = [
    'anchored-dropdown',
    align === 'left' ? 'align-left' : '',
    placement === 'top' ? 'place-top' : '',
    useFixed ? 'anchored-fixed' : '',
    closing ? 'closing' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const panel = mounted ? (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={ariaLabel}
      className={panelClasses}
      style={useFixed && pos ? { top: pos.top, left: pos.left } : undefined}
    >
      {children}
    </div>
  ) : null;

  if (trigger !== undefined) {
    return (
      <div ref={wrapRef} className="anchored-wrap">
        {trigger}
        {panel}
      </div>
    );
  }

  return panel;
}
