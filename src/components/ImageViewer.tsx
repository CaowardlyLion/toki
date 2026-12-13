import React, { useEffect } from 'react';
import { Icon } from './Icons.tsx';
import { usePresence } from '../usePresence.ts';

export function ImageViewer({
  src,
  alt,
  onClose,
}: {
  src: string | null;
  alt?: string;
  onClose: () => void;
}) {
  const { mounted, closing } = usePresence(Boolean(src));

  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  if (!mounted || !src) return null;

  return (
    <div className={`overlay${closing ? ' closing' : ''}`} onClick={onClose}>
      <div
        className={`dialog${closing ? ' closing' : ''}`}
        style={{ width: 'min(900px, 92vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-head">
          <span className="section-label">{alt || 'Image preview'}</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close image viewer">
            <Icon name="close" />
          </button>
        </div>
        <div className="dialog-body" style={{ alignItems: 'center', background: 'var(--white)' }}>
          <img
            src={src}
            alt={alt || 'Preview'}
            style={{ maxWidth: '100%', maxHeight: '72vh', objectFit: 'contain' }}
          />
        </div>
      </div>
    </div>
  );
}
